const assert = require("assert");
const fs = require("fs");
const vm = require("vm");
const source = fs.readFileSync("panel/web/identity-data.js", "utf8");
const create = vm.runInNewContext(source + "\ncreateIdentityData");
(async () => {
  let response, renders = 0, epoch = 1, deferred;
  const service = create({
    jget: async () => { if (response instanceof Error) throw response; return response; },
    getWorkspaceEpoch: () => epoch,
    renderSettings: () => renders++,
  });
  response = {ok: true, users: [{openid: "u", name: "用户"}], groups: [{openid: "g", name: "群"}]};
  await service.refreshIdentities();
  assert.strictEqual(service.identityName("users", "u"), "用户");
  assert.strictEqual(service.identityName("groups", "g"), "群");
  assert.strictEqual(service.identityName("groups", "missing"), "");
  response = {names: {c: "频道"}, guild_ids: {c: "server"}};
  await service.refreshChannelNames();
  assert.strictEqual(service.getChannelNames().c, "频道");
  assert.strictEqual(service.getChannelNameState().guildIds.c, "server");
  response = new Error("offline");
  await service.refreshIdentities();
  await service.refreshChannelNames();
  assert.strictEqual(service.identityName("groups", "g"), "群");
  assert.strictEqual(service.getChannelNames().c, "频道");
  assert.strictEqual(renders, 3);
  response = new Promise(resolve => { deferred = resolve; });
  const staleIdentities = service.refreshIdentities(); epoch++;
  deferred({ok: true, groups: [{openid: "g", name: "旧账号"}]});
  await staleIdentities; assert.strictEqual(service.identityName("groups", "g"), "群");
  response = new Promise(resolve => { deferred = resolve; });
  const staleChannels = service.refreshChannelNames(); epoch++;
  deferred({names: {c: "旧频道"}, guild_ids: {c: "old"}});
  await staleChannels; assert.strictEqual(service.getChannelNames().c, "频道"); assert.strictEqual(service.getChannelNameState().guildIds.c, "server");
  assert.strictEqual(renders, 3);
  let resolveFirst, resolveSecond;
  response = new Promise(resolve => { resolveFirst = resolve; }); const firstIdentity = service.refreshIdentities();
  response = new Promise(resolve => { resolveSecond = resolve; }); const secondIdentity = service.refreshIdentities();
  resolveSecond({ok:true, users:[{openid:"u",name:"新"}]}); await secondIdentity;
  resolveFirst({ok:true, users:[{openid:"u",name:"旧"}]}); await firstIdentity;
  assert.strictEqual(service.identityName("users", "u"), "新");
  response = new Promise(resolve => { resolveFirst = resolve; }); const firstChannel = service.refreshChannelNames();
  response = new Promise(resolve => { resolveSecond = resolve; }); const secondChannel = service.refreshChannelNames();
  resolveSecond({names:{c:"新频道"}}); await secondChannel; resolveFirst({names:{c:"旧频道"}}); await firstChannel;
  assert.strictEqual(service.getChannelNames().c, "新频道");
  response = new Promise(resolve => { resolveFirst = resolve; }); const early = service.refreshChannelNames();
  response = new Promise(resolve => { resolveSecond = resolve; }); const later = service.refreshChannelNames();
  resolveFirst({names:{c:"先完成"}}); await early; assert.strictEqual(service.getChannelNames().c, "先完成");
  resolveSecond({names:{c:"后完成"}}); await later; assert.strictEqual(service.getChannelNames().c, "后完成");
  service.setChannelNameState({names: {"123": "channel"}, guildIds: {"123": "456"}});
  assert.strictEqual(service.discordChannelUrl("123"), "https://discord.com/channels/456/123");
  assert.strictEqual(service.discordChannelUrl("invalid"), "");
  const saved = service.getChannelNameState(); service.clearChannelNames(); assert.strictEqual(service.getChannelNames()["123"], undefined);
  service.setChannelNameState(saved); assert.strictEqual(service.getChannelNames()["123"], "channel");
})().catch(err => { console.error(err); process.exitCode = 1; });
