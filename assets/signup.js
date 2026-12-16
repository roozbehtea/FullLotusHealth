/* Email signups (homepage newsletter, first-visit offer box). Sends the email address and a
   source tag to the Apps Script web app in _src/config.json. Nothing else is collected.
   An empty signup_url leaves the form in place and says the list is not open. */
(function () {
  var forms = document.querySelectorAll("form.signup");
  Array.prototype.forEach.call(forms, function (form) {
    var msg = form.querySelector(".gmsg");
    var btn = form.querySelector("button[type=submit]");
    var off = "The list is not open yet. Email info@fulllotushealth.com and we will add you.";
    var fail = "That did not go through. Please email info@fulllotushealth.com and we will add you.";
    function thanks() {
      var grow = form.querySelector(".grow");
      if (grow) grow.hidden = true;
      msg.className = "gmsg";
      msg.textContent = form.getAttribute("data-thanks") || "Thank you. You are on the list.";
    }
    function showError(text) {
      if (btn) btn.disabled = false;
      msg.className = "gmsg err";
      msg.textContent = text;
    }
    function notOpen() {
      return form.hasAttribute("data-demo") || form.getAttribute("action") === "#" || !form.getAttribute("action");
    }
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      if (form.elements.website && form.elements.website.value) { thanks(); return; }
      if (notOpen()) { showError(off); return; }
      var payload = {
        email: form.elements.email.value.trim(),
        source: form.elements.source ? form.elements.source.value : "",
        website: ""
      };
      if (btn) btn.disabled = true;
      msg.className = "gmsg";
      msg.textContent = "Sending...";
      fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        redirect: "follow",
        body: JSON.stringify(payload)
      }).then(function (r) { return r.json(); }).then(function (data) {
        if (data && data.ok) thanks();
        else showError(fail);
      }).catch(function () { showError(fail); });
    });
  });
})();
