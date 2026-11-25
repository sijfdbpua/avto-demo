/* Форма заявки. Без внешних запросов, без браузерных хранилищ, без вывода данных в консоль. */
(function () {
  'use strict';

  var form = document.getElementById('lead-form');
  if (!form) { return; }

  var endpoint = form.getAttribute('data-endpoint') || '';
  var counter_id = form.getAttribute('data-metrika') || '';
  var shop_phone = form.getAttribute('data-phone') || '';
  var submit_btn = document.getElementById('submit-btn');
  var status_box = document.getElementById('form-status');
  var submit_hint = document.getElementById('submit-hint');
  var consent_pd = form.elements.consent_pd;
  var is_sending = false;

  var MSG_NO_ENDPOINT = 'Режим разработки: адрес приёма заявок (form_endpoint) не настроен. Заявка не отправлена.';

  // Те же правила, что в build.py: 10 цифр после +7/8, первая цифра 3, 4, 8 или 9.
  function normalize_phone(raw) {
    var text = String(raw || '').trim();
    if (!/^\+?[0-9\s().\-]+$/.test(text)) { return null; }
    var digits = text.replace(/\D/g, '');
    if (text.charAt(0) === '+') {
      if (digits.length !== 11 || digits.charAt(0) !== '7') { return null; }
      digits = digits.slice(1);
    } else if (digits.length === 11 && (digits.charAt(0) === '7' || digits.charAt(0) === '8')) {
      digits = digits.slice(1);
    }
    if (digits.length !== 10 || '3489'.indexOf(digits.charAt(0)) === -1) { return null; }
    return '+7' + digits;
  }

  function set_status(kind, text) {
    status_box.className = 'status status-' + kind;
    status_box.textContent = text;
  }

  function set_field_error(field, message) {
    var err = document.getElementById('err-' + field.name);
    if (message) {
      field.setAttribute('aria-invalid', 'true');
      err.textContent = message;
      err.hidden = false;
    } else {
      field.removeAttribute('aria-invalid');
      err.textContent = '';
      err.hidden = true;
    }
  }

  function sync_button() {
    submit_btn.disabled = is_sending || !consent_pd.checked;
    submit_hint.hidden = consent_pd.checked;
  }

  function validate() {
    var name_ok = form.elements.name.value.trim() !== '';
    var phone = normalize_phone(form.elements.phone.value);
    set_field_error(form.elements.name, name_ok ? '' : 'Укажите имя.');
    set_field_error(form.elements.phone, phone ? '' : 'Введите российский номер, например +7 900 000-00-00.');
    if (!name_ok) { form.elements.name.focus(); return null; }
    if (!phone) { form.elements.phone.focus(); return null; }
    return phone;
  }

  function finish_success() {
    form.reset();
    set_status('ok', 'Заявка отправлена. Мы перезвоним вам в рабочее время.');
  }

  consent_pd.addEventListener('change', sync_button);
  form.elements.name.addEventListener('input', function () { set_field_error(this, ''); });
  form.elements.phone.addEventListener('input', function () { set_field_error(this, ''); });

  if (!endpoint) { set_status('warn', MSG_NO_ENDPOINT); }
  sync_button();
  // Возврат «назад» может восстановить галочку из кэша браузера: кнопку приводим в соответствие.
  window.addEventListener('pageshow', sync_button);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (is_sending || !consent_pd.checked) { return; }

    var phone = validate();
    if (!phone) { return; }

    // Honeypot: бот видит «успех», на сервер ничего не уходит.
    if (form.elements.hp_field.value !== '') { finish_success(); sync_button(); return; }

    if (!endpoint) { set_status('warn', MSG_NO_ENDPOINT); return; }

    var payload = {
      name: form.elements.name.value.trim(),
      phone: phone,
      car_and_task: form.elements.car_and_task.value.trim(),
      consent_pd: true,
      consent_marketing: form.elements.consent_marketing.checked,
      page: location.pathname
    };

    is_sending = true;
    sync_button();
    set_status('info', 'Отправляем заявку…');

    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 35000);

    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'omit',
      signal: controller.signal
    }).then(function (response) {
      if (!response.ok) { throw new Error('bad_status'); }
      finish_success();
      status_box.focus();
      try {
        if (counter_id && typeof window.ym === 'function') {
          window.ym(Number(counter_id), 'reachGoal', 'lead_form');
        }
      } catch (e) { /* сбой статистики не должен выглядеть как сбой заявки */ }
    }).catch(function () {
      set_status('error', 'Не удалось отправить заявку. Попробуйте ещё раз или позвоните нам: ' + shop_phone + '.');
    }).then(function () {
      clearTimeout(timer);
      is_sending = false;
      sync_button();
    });
  });
})();
