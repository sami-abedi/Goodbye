(function () {
  var team = window.TEAM || [];
  var stage = document.getElementById("stage");
  var grid = document.getElementById("grid");
  var pass = document.getElementById("pass");
  var passTitle = document.getElementById("pass-title");
  var passInput = document.getElementById("pass-input");
  var passErr = document.getElementById("pass-err");
  var passForm = document.getElementById("pass-form");
  var passOpen = document.getElementById("pass-open");
  var passClose = document.getElementById("pass-close");
  var letter = document.getElementById("letter");
  var dear = document.getElementById("dear");
  var seal = document.getElementById("seal");
  var mini = document.getElementById("mini");
  var body = document.getElementById("body");
  var back = document.getElementById("back");
  var lead = document.getElementById("lead");
  var current = null;
  var buttons = {};
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Opened notes stay in memory only, so a refresh locks them again.
  var opened = {};
  var busy = false;

  function bytes(text) {
    return Uint8Array.from(atob(text), function (ch) { return ch.charCodeAt(0); });
  }

  // Resolves with the note, or rejects when the password is wrong.
  async function decryptNote(person, password) {
    var subtle = window.crypto.subtle;
    var base = await subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
    var key = await subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt: bytes(person.salt), iterations: window.NOTE_ROUNDS },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]
    );
    var plain = await subtle.decrypt({ name: "AES-GCM", iv: bytes(person.iv) }, key, bytes(person.data));
    return new TextDecoder().decode(plain);
  }

  function clearError() {
    passErr.hidden = true;
    passErr.textContent = "";
  }

  function showError(message) {
    passErr.hidden = false;
    passErr.textContent = message;
    pass.classList.remove("is-shaking");
    void pass.offsetWidth;
    pass.classList.add("is-shaking");
  }

  function setDim(activeId) {
    team.forEach(function (person) {
      var button = buttons[person.id];
      if (!button) return;
      var dim = activeId && person.id !== activeId;
      button.classList.toggle("is-dim", dim);
      button.classList.toggle("is-picked", person.id === activeId);
    });
  }

  function writeNote(person) {
    dear.hidden = true;
    letter.setAttribute("aria-label", "Note for " + person.first);
    seal.textContent = person.first.charAt(0);
    mini.src = person.image;
    mini.alt = "";
    body.replaceChildren();
    opened[person.id]
      .split(/\n\s*\n/)
      .forEach(function (part) {
        var text = part.trim();
        if (!text) return;
        var paragraph = document.createElement("p");
        paragraph.textContent = text;
        body.appendChild(paragraph);
      });
  }

  function openLetter(person) {
    writeNote(person);
    stage.hidden = true;
    if (pass.open) pass.close();
    lead.hidden = true;
    letter.hidden = false;
    letter.classList.remove("is-open");
    window.scrollTo(0, 0);
    if (reduceMotion) {
      letter.classList.add("is-open");
      back.focus();
      return;
    }
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        letter.classList.add("is-open");
      });
    });
    back.focus();
  }

  function askPassword(person) {
    setDim(person.id);
    passTitle.textContent = "Open a note for " + person.first;
    clearError();
    passInput.value = "";
    pass.showModal();
    passInput.focus();
  }

  team.forEach(function (person, index) {
    var button = document.createElement("button");
    var lift = document.createElement("span");
    var shot = document.createElement("span");
    var img = document.createElement("img");
    var caption = document.createElement("span");

    button.type = "button";
    button.className = "card";
    lift.className = "lift";
    lift.style.setProperty("--delay", (index % 5) * 0.18 + "s");
    shot.className = "shot";
    img.src = person.image;
    img.alt = "";
    img.decoding = "async";
    caption.className = "caption";
    caption.textContent = person.name;

    shot.append(img, caption);
    lift.append(shot);
    button.append(lift);
    button.addEventListener("click", function () {
      current = person;
      if (opened[person.id]) {
        openLetter(person);
        return;
      }
      askPassword(person);
    });
    buttons[person.id] = button;
    grid.append(button);
  });

  if (!reduceMotion && window.matchMedia("(pointer: fine)").matches) {
    stage.addEventListener("pointermove", function (event) {
      var rect = stage.getBoundingClientRect();
      var x = (event.clientX - rect.left) / rect.width - 0.5;
      var y = (event.clientY - rect.top) / rect.height - 0.5;
      grid.style.setProperty("--ry", (x * 7).toFixed(2) + "deg");
      grid.style.setProperty("--rx", (5 - y * 5).toFixed(2) + "deg");
    });
    stage.addEventListener("pointerleave", function () {
      grid.style.setProperty("--ry", "0deg");
      grid.style.setProperty("--rx", "5deg");
    });
  }

  passForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!current || busy) return;
    var person = current;
    var typed = passInput.value.trim().toLowerCase();
    if (!typed) {
      showError("Enter the password to open this note.");
      return;
    }
    if (!window.crypto || !window.crypto.subtle) {
      showError("This page needs a secure (https) link to open notes.");
      return;
    }
    busy = true;
    passOpen.disabled = true;
    passOpen.textContent = "Opening…";
    var message = null;
    try {
      message = await decryptNote(person, typed);
    } catch (error) {
      message = null;
    }
    busy = false;
    passOpen.disabled = false;
    passOpen.textContent = "Open note";
    // The pop-up may have been closed, or moved to someone else, meanwhile.
    if (!pass.open || current !== person) return;
    if (message === null) {
      showError("That password does not match. Try again.");
      return;
    }
    opened[person.id] = message;
    openLetter(person);
  });

  passInput.addEventListener("input", clearError);

  passClose.addEventListener("click", function () { pass.close(); });

  // Runs for the Close button, the Esc key, and after a note opens.
  pass.addEventListener("close", function () {
    clearError();
    passInput.value = "";
    setDim(null);
    if (letter.hidden && current) buttons[current.id].focus();
  });

  back.addEventListener("click", function () {
    letter.hidden = true;
    letter.classList.remove("is-open");
    stage.hidden = false;
    lead.hidden = false;
    body.replaceChildren();
    if (current) buttons[current.id].focus();
  });
})();
