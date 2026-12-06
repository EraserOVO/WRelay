const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const c = vm.createContext({URL}); vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/source-addresses.js"), "utf8"), c);
assert.equal(c.xSourceKey("@alice"), "alice"); assert.equal(c.xSourceKey("https://rss.test/twitter/user/alice"), "alice");
assert.equal(c.xSourceProfileUrl("https://x.com/alice"), "https://x.com/alice"); assert.equal(c.xSourceProfileUrl("https://other.test/a"), "");
assert.equal(c.bilibiliSourceId("tag", " 12 "), "tag:12"); assert.equal(c.bilibiliSourceUrl({kind: "up", value: "123"}), "https://space.bilibili.com/123");
assert.equal(c.bilibiliSourceUrl({kind: "tag", value: "a b"}), "https://search.bilibili.com/all?keyword=a%20b");
assert.equal(c.normalizeYoutubeChannelValue("https://www.youtube.com/@Example"), "@Example");
assert.equal(c.youtubeSourceId("Example"), "channel:@Example"); assert.equal(c.youtubeChannelUrl("Example"), "https://www.youtube.com/@Example");
assert.equal(c.normalizeYoutubeChannelValue("https://other.test/@Example"), "");
const config = {};
const x = {id:"xRsshubBase", value:" https://rss.test/// "}; assert.equal(c.updateSourcePollingSetting(config,x),true); assert.equal(config.x_rsshub_base,"https://rss.test///");
const bili = {id:"bilibiliRsshubBase", value:" https://rss.test/// "}; c.updateSourcePollingSetting(config,bili); assert.equal(config.bilibili_rsshub_base,"https://rss.test");
for (const [id, key] of [["xPollInterval", "x_rss_poll_interval"], ["bilibiliPollInterval", "bilibili_poll_interval"], ["youtubePollInterval", "youtube_poll_interval"]]) { const field={id,value:"3"}; c.updateSourcePollingSetting(config,field); assert.equal(config[key],30); field.value="bad"; c.updateSourcePollingSetting(config,field); assert.equal(config[key],300); }
assert.equal(c.updateSourcePollingSetting(config,{id:"other"}),false); assert.equal(c.updateSourcePollingSetting(config,{id:"toString"}),false);
console.log("PASS - source address normalization");
