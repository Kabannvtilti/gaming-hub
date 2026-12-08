import {validateName, validateEmail, validateMessage, validateAgreement} from './validation-rules.js';

const form = document.querySelector('#feedback');
const button = form.querySelector('button[type=submit]');
const status = document.querySelector('#form-status');
const rules = {name: validateName, email: validateEmail, message: validateMessage, consent: validateAgreement};

function check(name) {
  const field = form.elements.namedItem(name);
  const error = rules[name](field.type === 'checkbox' ? field.checked : field.value) ||
    (field.maxLength > 0 && field.value.length > field.maxLength ? 'Перевищено максимальну довжину.' : '');
  document.querySelector('#' + name + '-error').textContent = error;
  field.setAttribute('aria-invalid', String(Boolean(error)));
  return !error;
}

form.addEventListener('input', event => {
  if (event.target.getAttribute('aria-invalid') === 'true') check(event.target.name);
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (button.disabled) return;
  const invalid = Object.keys(rules).filter(name => !check(name));
  if (invalid.length) {
    status.textContent = 'Перевір поля з помилками.';
    form.elements.namedItem(invalid[0]).focus();
    return;
  }
  button.disabled = true;
  status.textContent = 'Надсилаємо повідомлення…';
  try {
    const response = await fetch('/', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams(new FormData(form)),
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    form.reset();
    status.textContent = 'Дякуємо! Повідомлення надіслано.';
  } catch {
    status.textContent = 'Не вдалося надіслати повідомлення. Поля збережено. Спробуй ще раз.';
  } finally {
    button.disabled = false;
  }
});
button.disabled = false;
