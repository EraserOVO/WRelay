function createQQDetails({getWorkspaceEpoch, getSettings, setConfirmButtons, setConfirmAction, showAlert, saveAndReload}) {
function editQQDetails(user, isGroup) {
  const openid = String(user.openid);
  const epoch = getWorkspaceEpoch();
  document.getElementById("confirmTitle").textContent = isGroup ? window.wrelayT("编辑群资料") : window.wrelayT("编辑用户资料");
  const body = document.getElementById("confirmBody");
  body.innerHTML = "";
  function field(labelText, value, maxLength, inputMode) {
    const label = document.createElement("label");
    label.textContent = window.wrelayT(labelText);
    label.style.display = "block";
    const input = document.createElement("input");
    input.type = "text";
    input.value = value || "";
    input.maxLength = maxLength;
    input.style.width = "100%";
    if (inputMode) input.inputMode = inputMode;
    label.appendChild(input);
    body.appendChild(label);
    return input;
  }
  const name = field("名称", user.name, 100);
  const account = field(isGroup ? "QQ群号" : "QQ 账号", user.qq_id, 20, "numeric");
  setConfirmButtons("保存", true);
  setConfirmAction(async function () {
    if (epoch !== getWorkspaceEpoch()) return;
    const value = account.value.trim();
    if (value && !/^[0-9]+$/.test(value)) {
      showAlert(window.wrelayT("保存失败"), (isGroup ? window.wrelayT("QQ群号") : window.wrelayT("QQ 账号")) + window.wrelayT("请填写数字，或留空。"));
      return;
    }
    const current = (getSettings()[isGroup ? "qq_group_openids" : "qq_user_openids"] || []).find(function (item) { return String(item.openid) === openid; });
    if (!current) {
      showAlert(window.wrelayT("保存失败"), window.wrelayT("该用户已不存在，请刷新后重试。"));
      return;
    }
    current.name = name.value.trim();
    current.qq_id = value;
    await saveAndReload();
  });
  document.getElementById("confirmModal").style.display = "flex";
  name.focus();
}
return {editQQDetails};
}
