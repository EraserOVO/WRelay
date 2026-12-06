const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(__dirname, "../panel/web/user-errors.js"), "utf8"), ctx);
assert.equal(ctx.localizeUserError("", "默认"), "默认");
assert.match(ctx.localizeUserError("HTTP 503 no_available_workers"), /HTTP 503.*服务商暂时不可用/);
assert.match(ctx.localizeUserError("connection refused"), /连接被拒绝/);
assert.match(ctx.localizeUserError("ReadTimeout"), /读取超时/);
assert.equal(ctx.localizeUserError("unknown internal string", "失败"), "失败");
assert.equal(ctx.localizeUserError("中文错误"), "中文错误");
console.log("PASS - user-facing error localization");
