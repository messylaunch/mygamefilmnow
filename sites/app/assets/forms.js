/* ============================================================
   GameFilmNow — "Flag on the play" form validation
   Replaces the browser's plain "Please fill out this field" bubble and
   alert() boxes with on-brand feedback:
     • a yellow penalty flag tosses in and calls the foul
     • each missing field shakes, glows, and gets its own message
     • fixed fields flip to a green check as you type
   Usage:
     <form data-validate> … </form>            (auto-wired)
     GFNForm.check(containerEl)  → true/false  (for non-<form> flows)
   Optional per-field: data-msg="Custom message"
   ============================================================ */
(function () {
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function labelFor(el) {
    var f = el.closest('.field');
    var l = f && f.querySelector('label');
    return l ? l.textContent.replace(/\s*\(.*\)\s*$/, '').trim() : 'This field';
  }

  function problem(el) {
    var v = (el.value || '').trim();
    var type = (el.getAttribute('type') || '').toLowerCase();
    if (el.type === 'checkbox' && el.required && !el.checked) return el.dataset.msg || 'Check this box to continue';
    if (el.required && !v) return el.dataset.msg || labelFor(el) + ' — still needed';
    if (!v) return '';
    if (type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'That email doesn’t look right — check for the @ and the .com';
    if (type === 'tel' && v.replace(/\D/g, '').length < 10) return 'Mobile needs all 10 digits so we can text you';
    return '';
  }

  function msgEl(el) {
    var f = el.closest('.field') || el.parentNode;
    var m = f.querySelector(':scope > .field-error');
    if (!m) {
      m = document.createElement('div');
      m.className = 'field-error';
      m.setAttribute('role', 'alert');
      f.appendChild(m);
    }
    return m;
  }

  function mark(el, msg) {
    var f = el.closest('.field') || el.parentNode;
    var m = msgEl(el);
    if (msg) {
      f.classList.remove('is-valid');
      f.classList.remove('is-invalid'); void f.offsetWidth; // restart shake
      f.classList.add('is-invalid');
      m.innerHTML = '<span class="fe-flag" aria-hidden="true"></span>' + msg;
      el.setAttribute('aria-invalid', 'true');
    } else {
      var was = f.classList.contains('is-invalid');
      f.classList.remove('is-invalid');
      if (was) f.classList.add('is-valid');
      m.textContent = '';
      el.removeAttribute('aria-invalid');
    }
  }

  function markGroup(g, msg) {
    var m = g.querySelector(':scope > .field-error');
    if (!m) { m = document.createElement('div'); m.className = 'field-error'; m.setAttribute('role', 'alert'); g.appendChild(m); }
    if (msg) {
      g.classList.remove('is-valid', 'is-invalid'); void g.offsetWidth; g.classList.add('is-invalid');
      m.innerHTML = '<span class="fe-flag" aria-hidden="true"></span>' + msg;
    } else {
      if (g.classList.contains('is-invalid')) g.classList.add('is-valid');
      g.classList.remove('is-invalid'); m.textContent = '';
    }
  }

  function fields(root) {
    return Array.prototype.filter.call(
      root.querySelectorAll('input, select, textarea'),
      function (el) { return !el.disabled && el.type !== 'hidden' && !el.closest('[data-require-one]') && el.closest('label,.field') && (el.offsetParent !== null || el.type === 'checkbox' || el.type === 'radio'); }
    );
  }

  // the penalty flag toast
  var toastT;
  function flag(count) {
    var t = document.getElementById('gfnFlag');
    if (!t) {
      t = document.createElement('div');
      t.id = 'gfnFlag';
      t.className = 'flag-toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      t.innerHTML = '<span class="ft-flag" aria-hidden="true"><i></i></span><div><b>Flag on the play</b><small></small></div>';
      document.body.appendChild(t);
    }
    t.querySelector('small').textContent = count === 1
      ? '1 thing still needed. It’s marked in red.'
      : count + ' things still needed. They’re marked in red.';
    t.classList.toggle('low', !!document.querySelector('.modal-back.open')); // don't cover a popup's title
    t.classList.remove('show'); void t.offsetWidth;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('show'); }, 3600);
  }

  function check(root, btn) {
    var bad = [];
    fields(root).forEach(function (el) {
      var p = problem(el);
      mark(el, p);
      if (p) bad.push(el);
    });
    // chip groups: <div class="field" data-require-one data-msg="…"> with checkboxes/radios inside
    root.querySelectorAll('[data-require-one]').forEach(function (g) {
      var any = g.querySelector('input:checked');
      var first = g.querySelector('input');
      markGroup(g, any ? '' : (g.dataset.msg || 'Pick at least one'));
      if (!any && first) bad.push(first);
    });
    if (bad.length) {
      if (!root.closest('.modal-back')) flag(bad.length);
      if (btn) { btn.classList.remove('btn-nope'); void btn.offsetWidth; btn.classList.add('btn-nope'); }
      bad[0].focus({ preventScroll: true });
      bad[0].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      return false;
    }
    return true;
  }

  function live(root) {
    root.addEventListener('input', function (e) {
      var el = e.target, f = el.closest && el.closest('.field');
      if (!f || !(f.classList.contains('is-invalid') || f.classList.contains('is-valid'))) return;
      mark(el, problem(el));
    });
    root.addEventListener('change', function (e) {
      var g = e.target.closest && e.target.closest('[data-require-one]');
      if (g) { if (g.classList.contains('is-invalid')) markGroup(g, g.querySelector('input:checked') ? '' : (g.dataset.msg || 'Pick at least one')); return; }
      var el = e.target, f = el.closest && el.closest('.field');
      if (f && f.classList.contains('is-invalid')) mark(el, problem(el));
    });
  }

  function wire(form) {
    if (form.__gfn) return; form.__gfn = true;
    form.setAttribute('novalidate', '');
    live(form);
    form.addEventListener('submit', function (e) {
      var btn = form.querySelector('[type=submit]');
      if (!check(form, btn)) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true); // capture: runs before the page's own submit handler
  }

  function init() { document.querySelectorAll('form[data-validate]').forEach(wire); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.GFNForm = { check: check, live: live, wire: wire };
})();
