import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn(),
}));

vi.mock('../services/notificationHooks.js', () => ({
  notifyCollabEvent: vi.fn(),
}));

import app from '../app.js';
import MatchCache from '../models/MatchCache.js';
import Project from '../models/Project.js';
import User from '../models/User.js';
import CollabRequest from '../models/CollabRequest.js';
import { notifyCollabEvent } from '../services/notificationHooks.js';

let mongoServer;

async function registerAndAgent({ name, username, email, role = 'user', skills = [], availability = 'open-to-collab', isBanned = false }) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    name,
    username,
    email,
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  const userId = res.body.data.user._id;
  await User.updateOne({ _id: userId }, { role, skills, availability, isBanned });
  return { agent, userId };
}

async function createProject(ownerId, overrides = {}) {
  return Project.create({
    title: 'Collab Project',
    summary: 'A project used for collaboration tests.',
    category: 'Web App',
    owner: ownerId,
    isOpenToCollab: true,
    ...overrides,
  });
}

async function sendRequest(agent, projectId, message = 'I can help build this.', roleWanted = 'React Dev') {
  return agent.post('/api/collab-requests').send({ projectId, message, roleWanted });
}

async function findPendingRequest(requesterId) {
  return CollabRequest.findOne({ requester: requesterId, status: 'pending' });
}

describe('Collaboration Requests', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Project.syncIndexes();
    await CollabRequest.syncIndexes();
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    await Promise.all([
      User.deleteMany({}),
      Project.deleteMany({}),
      CollabRequest.deleteMany({}),
      MatchCache.deleteMany({}),
    ]);
  });

  describe('authentication and authorization', () => {
    it('requires auth on every endpoint', async () => {
      const paths = [
        ['get', '/api/collab-requests/sent'],
        ['get', '/api/collab-requests/received'],
        ['get', '/api/collab-requests/received/pending-count'],
        ['post', '/api/collab-requests'],
        ['patch', '/api/collab-requests/abc/respond'],
        ['patch', '/api/collab-requests/abc/cancel'],
        ['delete', '/api/collab-requests/abc'],
        ['get', '/api/projects/abc/my-collab-status'],
        ['delete', '/api/projects/abc/collaborators/u1'],
      ];
      for (const [method, path] of paths) {
        const res = await request(app)[method](path);
        expect(res.status).toBe(401);
      }
    });
  });

  describe('POST /api/collab-requests rules', () => {
    it('rejects invalid payloads, drafts, closed projects, own project, collaborators, duplicate pending, and enforces message limits', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Owner', username: 'owner1', email: 'owner1@example.com',
      });
      const { agent: strangerAgent } = await registerAndAgent({
        name: 'Stranger', username: 'stranger1', email: 'stranger1@example.com',
      });

      const draft = await createProject(ownerId, { isDraft: true });
      const closed = await createProject(ownerId, { isOpenToCollab: false });
      const own = await createProject(ownerId);
      const open = await createProject(ownerId);

      const resShort = await strangerAgent.post('/api/collab-requests').send({ projectId: open._id.toString(), message: 'short' });
      expect(resShort.status).toBe(400);

      const resLong = await strangerAgent.post('/api/collab-requests').send({ projectId: open._id.toString(), message: 'x'.repeat(501) });
      expect(resLong.status).toBe(400);

      const resRole = await strangerAgent.post('/api/collab-requests').send({ projectId: open._id.toString(), message: 'This is a valid message.', roleWanted: 'x'.repeat(61) });
      expect(resRole.status).toBe(400);

      const resDraft = await strangerAgent.post('/api/collab-requests').send({ projectId: draft._id.toString(), message: 'This is a valid message.' });
      expect(resDraft.status).toBe(404);

      const resClosed2 = await strangerAgent.post('/api/collab-requests').send({ projectId: closed._id.toString(), message: 'This is a valid message.' });
      expect(resClosed2.status).toBe(400);

      const resOwn2 = await ownerAgent.post('/api/collab-requests').send({ projectId: own._id.toString(), message: 'This is a valid message.' });
      expect(resOwn2.status).toBe(400);

      // valid request
      const resCollab = await sendRequest(strangerAgent, open._id.toString());
      expect(resCollab.status).toBe(201);

      // duplicate pending
      const resDuplicate = await sendRequest(strangerAgent, open._id.toString());
      expect(resDuplicate.status).toBe(409);

      // already a collaborator
      const { agent: collabAgent, userId: collabUserId } = await registerAndAgent({
        name: 'Collab User', username: 'collab_user', email: 'collab_user@example.com',
      });
      await Project.updateOne({ _id: open._id }, { $addToSet: { collaborators: collabUserId } });
      const resAfterCollab = await sendRequest(collabAgent, open._id.toString());
      expect(resAfterCollab.status).toBe(409);
    });
  });

  describe('GET sent/received/pending-count', () => {
    it('returns paginated lists with status filter and public summaries only', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Owner', username: 'owner2', email: 'owner2@example.com',
      });
      const { agent: reqAgent } = await registerAndAgent({
        name: 'Requester', username: 'requester2', email: 'requester2@example.com',
      });

      const project = await createProject(ownerId);
      const res1 = await sendRequest(reqAgent, project._id.toString());
      expect(res1.status).toBe(201);

      const resOwnerSent = await ownerAgent.get('/api/collab-requests/sent');
      expect(resOwnerSent.status).toBe(200);
      expect(resOwnerSent.body.data.items).toHaveLength(0);

      const resReceived = await ownerAgent.get('/api/collab-requests/received');
      expect(resReceived.status).toBe(200);
      expect(resReceived.body.data.items).toHaveLength(1);
      const item = resReceived.body.data.items[0];
      expect(String(item.project._id)).toBe(String(project._id));
      expect(item.requester).toMatchObject({ username: 'requester2' });
      expect(item.requester.email).toBeUndefined();
      expect(item.requester.password).toBeUndefined();
      expect(item.requester.isBanned).toBeUndefined();

      const countRes = await ownerAgent.get('/api/collab-requests/received/pending-count');
      expect(countRes.status).toBe(200);
      expect(countRes.body.data.count).toBe(1);

      const filtered = await reqAgent.get('/api/collab-requests/sent?status=pending');
      expect(filtered.status).toBe(200);
      expect(filtered.body.data.items).toHaveLength(1);
      expect(filtered.body.data.pagination.total).toBe(1);

      const filteredNone = await reqAgent.get('/api/collab-requests/sent?status=accepted');
      expect(filteredNone.status).toBe(200);
      expect(filteredNone.body.data.items).toHaveLength(0);
    });
  });

  describe('respond / cancel / delete rules', () => {
    it('enforces ownership, accept adds collaborator, and re-request after reject/cancel', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Owner', username: 'owner3', email: 'owner3@example.com',
      });
      const { agent: reqAgent, userId: reqUserId } = await registerAndAgent({
        name: 'Requester', username: 'requester3', email: 'requester3@example.com',
      });
      const { agent: strangerAgent } = await registerAndAgent({
        name: 'Stranger', username: 'stranger3', email: 'stranger3@example.com',
      });

      const project = await createProject(ownerId);

      const reqRes = await sendRequest(reqAgent, project._id.toString());
      expect(reqRes.status).toBe(201);
      const requestId = reqRes.body.data.collabRequest._id;

      // stranger cannot respond
      const badRespond = await strangerAgent.patch(`/api/collab-requests/${requestId}/respond`).send({ status: 'accepted' });
      expect(badRespond.status).toBe(403);

      // invalid status enum rejected by validation
      const badStatus = await ownerAgent.patch(`/api/collab-requests/${requestId}/respond`).send({ status: 'maybe' });
      expect(badStatus.status).toBe(400);

      // cancel by non-requester
      const badCancel = await strangerAgent.patch(`/api/collab-requests/${requestId}/cancel`);
      expect(badCancel.status).toBe(403);

      // delete pending forbidden
      const badDelete = await reqAgent.delete(`/api/collab-requests/${requestId}`);
      expect(badDelete.status).toBe(400);

      // owner rejects
      const rejectRes = await ownerAgent.patch(`/api/collab-requests/${requestId}/respond`).send({ status: 'rejected' });
      expect(rejectRes.status).toBe(200);
      expect(rejectRes.body.data.collabRequest.status).toBe('rejected');

      // respond again -> 409
      const respondAgain = await ownerAgent.patch(`/api/collab-requests/${requestId}/respond`).send({ status: 'rejected' });
      expect(respondAgain.status).toBe(409);

      // cancel rejected -> 409
      const cancelRejected = await reqAgent.patch(`/api/collab-requests/${requestId}/cancel`);
      expect(cancelRejected.status).toBe(409);

      // delete rejected request by owner
      const delRejected = await ownerAgent.delete(`/api/collab-requests/${requestId}`);
      expect(delRejected.status).toBe(200);

      // new request allowed after rejection
      const reReq = await sendRequest(reqAgent, project._id.toString());
      expect(reReq.status).toBe(201);
      const newRequestId = reReq.body.data.collabRequest._id;

      // owner accepts new request
      const acceptRes = await ownerAgent.patch(`/api/collab-requests/${newRequestId}/respond`).send({ status: 'accepted' });
      expect(acceptRes.status).toBe(200);

      // requester added to project collaborators
      const updatedProject = await Project.findById(project._id);
      expect(updatedProject.collaborators.map((c) => String(c))).toContain(String(reqUserId));

      // delete non-pending request allowed for requester
      const delRes = await reqAgent.delete(`/api/collab-requests/${newRequestId}`);
      expect(delRes.status).toBe(200);

      // cancel: requester cancels own pending request on a second project
      const project2 = await createProject(ownerId);
      const req2 = await sendRequest(reqAgent, project2._id.toString());
      expect(req2.status).toBe(201);
      const req2Id = req2.body.data.collabRequest._id;
      const cancelRes = await reqAgent.patch(`/api/collab-requests/${req2Id}/cancel`);
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.data.collabRequest.status).toBe('cancelled');

      // new request to same project allowed after cancel
      const reReq2 = await sendRequest(reqAgent, project2._id.toString());
      expect(reReq2.status).toBe(201);
    });

    it('allows a new request after leaving a project', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Owner', username: 'owner4', email: 'owner4@example.com',
      });
      const { agent: collabAgent, userId: collabUserId } = await registerAndAgent({
        name: 'Collab User', username: 'collab4', email: 'collab4@example.com',
      });

      const project = await createProject(ownerId, { collaborators: [collabUserId] });

      const leaveRes = await collabAgent.post(`/api/projects/${project._id}/leave`);
      expect(leaveRes.status).toBe(200);

      const reqRes = await sendRequest(collabAgent, project._id.toString());
      expect(reqRes.status).toBe(201);
    });
  });

  describe('remove collaborator, leave, my-collab-status', () => {
    it('enforces ownership, updates collaborators, and returns status', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Owner', username: 'owner5', email: 'owner5@example.com',
      });
      const { agent: collabAgent, userId: collabUserId } = await registerAndAgent({
        name: 'Collab User', username: 'collab5', email: 'collab5@example.com',
      });
      const { agent: strangerAgent } = await registerAndAgent({
        name: 'Stranger', username: 'stranger5', email: 'stranger5@example.com',
      });

      const project = await createProject(ownerId, { collaborators: [collabUserId] });

      const statusAsCollab = await collabAgent.get(`/api/projects/${project._id}/my-collab-status`);
      expect(statusAsCollab.status).toBe(200);
      expect(statusAsCollab.body.data.isCollaborator).toBe(true);
      expect(statusAsCollab.body.data.pendingRequestId).toBeNull();

      const statusAsStranger = await strangerAgent.get(`/api/projects/${project._id}/my-collab-status`);
      expect(statusAsStranger.status).toBe(200);
      expect(statusAsStranger.body.data.isCollaborator).toBe(false);

      // remove: non-owner forbidden
      const removeForbidden = await collabAgent.delete(`/api/projects/${project._id}/collaborators/${collabUserId}`);
      expect(removeForbidden.status).toBe(403);

      // remove: target not a collaborator
      const removeMissing = await ownerAgent.delete(`/api/projects/${project._id}/collaborators/${ownerId}`);
      expect(removeMissing.status).toBe(404);

      // owner removes
      const removeRes = await ownerAgent.delete(`/api/projects/${project._id}/collaborators/${collabUserId}`);
      expect(removeRes.status).toBe(200);

      const afterRemove = await Project.findById(project._id);
      expect(afterRemove.collaborators).toHaveLength(0);

      const statusAfter = await collabAgent.get(`/api/projects/${project._id}/my-collab-status`);
      expect(statusAfter.body.data.isCollaborator).toBe(false);

      // leave: non-collab user
      const leaveForbidden = await strangerAgent.post(`/api/projects/${project._id}/leave`);
      expect(leaveForbidden.status).toBe(403);
    });

    it('returns pendingRequestId for a pending request', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Owner', username: 'owner6', email: 'owner6@example.com',
      });
      const { agent: reqAgent } = await registerAndAgent({
        name: 'Requester', username: 'requester6', email: 'requester6@example.com',
      });
      const project = await createProject(ownerId);
      const reqRes = await sendRequest(reqAgent, project._id.toString());
      expect(reqRes.status).toBe(201);
      const pendingRequestId = reqRes.body.data.collabRequest._id;

      const statusRes = await reqAgent.get(`/api/projects/${project._id}/my-collab-status`);
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.data.isCollaborator).toBe(false);
      expect(statusRes.body.data.pendingRequestId).toBe(pendingRequestId);
    });
  });

  describe('pending request limit (10) and cache invalidation', () => {
    it('rejects the 11th pending request for a user and allows re-request after cancel', async () => {
      const { agent: reqAgent, userId: reqUserId } = await registerAndAgent({
        name: 'Requester', username: 'req7', email: 'req7@example.com',
      });

      const owners = [];
      for (let i = 0; i < 10; i += 1) {
        const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
          name: 'Owner ' + i, username: 'owner7_' + i, email: `owner7_${i}@example.com`,
        });
        owners.push({ agent: ownerAgent, userId: ownerId });
      }

      const projects = [];
      for (let i = 0; i < 10; i += 1) {
        const p = await createProject(owners[i].userId);
        projects.push(p);
      }

      for (const p of projects) {
        const res = await sendRequest(reqAgent, p._id.toString());
        expect(res.status).toBe(201);
      }

      // 11th project -> rejected
      const extraOwner = (await registerAndAgent({ name: 'Extra Owner', username: 'owner7_extra', email: 'owner7_extra@example.com' }));
      const extraProject = await createProject(extraOwner.userId);
      const res11 = await sendRequest(reqAgent, extraProject._id.toString());
      expect(res11.status).toBe(400);

      // cancel one, then the same project can be requested again
      const collabRequests = await CollabRequest.find({ requester: reqUserId, status: 'pending' }).sort({ createdAt: 1 });
      expect(collabRequests).toHaveLength(10);
      const first = collabRequests[0];
      const cancelRes = await reqAgent.patch(`/api/collab-requests/${first._id}/cancel`);
      expect(cancelRes.status).toBe(200);

      const reReq = await sendRequest(reqAgent, first.project.toString());
      expect(reReq.status).toBe(201);
    });

    it('invalidates collaborator-match cache when collaborators change', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Owner', username: 'owner8', email: 'owner8@example.com',
      });
      const { agent: collabAgent, userId: collabUserId } = await registerAndAgent({
        name: 'Collab User', username: 'collab8', email: 'collab8@example.com',
      });

      const project = await createProject(ownerId, { collaborators: [collabUserId] });

      await MatchCache.create({
        kind: 'collaborator-match',
        targetId: project._id,
        source: 'basic',
        payload: { matches: [] },
        cachedAt: new Date(),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });

      const removeRes = await ownerAgent.delete(`/api/projects/${project._id}/collaborators/${collabUserId}`);
      expect(removeRes.status).toBe(200);

      const cacheEntry = await MatchCache.findOne({ kind: 'collaborator-match', targetId: project._id });
      expect(cacheEntry).toBeNull();
    });
  });

  describe('notifyCollabEvent hook', () => {
    it('is called for created, accepted, rejected, cancelled, and removed events', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Owner', username: 'owner9', email: 'owner9@example.com',
      });
      const { agent: reqAgent, userId: reqUserId } = await registerAndAgent({
        name: 'Requester', username: 'requester9', email: 'requester9@example.com',
      });

      const project = await createProject(ownerId);

      await sendRequest(reqAgent, project._id.toString());
      expect(notifyCollabEvent).toHaveBeenCalledWith(
        'created',
        expect.objectContaining({ projectId: project._id })
      );

      const pending = await findPendingRequest(reqUserId);
      expect(pending).not.toBeNull();
      await ownerAgent.patch(`/api/collab-requests/${pending._id}/respond`).send({ status: 'rejected' });
      expect(notifyCollabEvent).toHaveBeenCalledWith(
        'rejected',
        expect.objectContaining({ requestId: pending._id })
      );

      const newReq = await sendRequest(reqAgent, project._id.toString());
      expect(newReq.status).toBe(201);
      const pending2 = await findPendingRequest(reqUserId);
      await reqAgent.patch(`/api/collab-requests/${pending2._id}/cancel`);
      expect(notifyCollabEvent).toHaveBeenCalledWith(
        'cancelled',
        expect.objectContaining({ requestId: pending2._id })
      );

      const acceptProject = await createProject(ownerId);
      await sendRequest(reqAgent, acceptProject._id.toString());
      const pending3 = await findPendingRequest(reqUserId);
      await ownerAgent.patch(`/api/collab-requests/${pending3._id}/respond`).send({ status: 'accepted' });
      expect(notifyCollabEvent).toHaveBeenCalledWith(
        'accepted',
        expect.objectContaining({ requestId: pending3._id })
      );

      // removed event: delete a non-pending request (rejected one from first project is deleted above; create one and delete)
      const delProject = await createProject(ownerId);
      await sendRequest(reqAgent, delProject._id.toString());
      const pendingDel = await findPendingRequest(reqUserId);
      // make it non-pending via cancel, then delete
      await reqAgent.patch(`/api/collab-requests/${pendingDel._id}/cancel`);
      const delRes = await reqAgent.delete(`/api/collab-requests/${pendingDel._id}`);
      expect(delRes.status).toBe(200);
      expect(notifyCollabEvent).toHaveBeenCalledWith(
        'cancelled',
        expect.anything()
      );
      expect(notifyCollabEvent).not.toHaveBeenCalledWith('removed', expect.anything());

      // removed event via collaborator removal
      const { agent: collabAgent2, userId: collabUserId2 } = await registerAndAgent({
        name: 'Collab2', username: 'collab9', email: 'collab9@example.com',
      });
      const removeProject = await createProject(ownerId, { collaborators: [collabUserId2] });
      await MatchCache.create({
        kind: 'collaborator-match',
        targetId: removeProject._id,
        source: 'basic',
        payload: { matches: [] },
        cachedAt: new Date(),
        expiresAt: new Date(Date.now() + 60000),
      });
      const removeRes = await ownerAgent.delete(`/api/projects/${removeProject._id}/collaborators/${collabUserId2}`);
      expect(removeRes.status).toBe(200);
      expect(notifyCollabEvent).toHaveBeenCalledWith(
        'removed',
        expect.objectContaining({ projectId: removeProject._id })
      );
    });
  });
});
