export let signedInProfile = null;
const trigger = document.querySelector('#open-account');
const dialog = document.querySelector('#account-dialog');
const form = document.querySelector('#account-form');
const status = document.querySelector('#account-status');
const registration = document.querySelector('#register-fields');
const submit = document.querySelector('#account-submit');
const toggle = document.querySelector('#account-switch');
const logout = document.querySelector('#account-logout');
const steamLogin = document.querySelector('#account-steam-login');
const steamLink = document.querySelector('#account-steam-link');
const current = new URL(location.href);
const steamResult = current.searchParams.get('steam');
if (steamResult) {
  current.searchParams.delete('steam');
  history.replaceState(null, '', current.pathname + current.search + current.hash);
}
let registering = false;

export const steamLoginHref = path => '/api/steam/start?' + new URLSearchParams({next:path});
steamLogin.href = steamLoginHref(location.pathname + location.hash);
steamLink.action = '/api/steam/link?' + new URLSearchParams({next:location.pathname + location.hash});

async function request(input) {
  const response = await fetch('/api/account', {
    method: input ? 'POST' : 'GET', cache: 'no-store',
    headers: input ? {'Content-Type': 'application/json'} : {},
    body: input ? JSON.stringify(input) : undefined,
    signal: AbortSignal.timeout(10000)
  });
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Акаунт тимчасово недоступний.');
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Не вдалося виконати дію.');
  return data.profile;
}

function setMode(next) {
  registering = next;
  registration.hidden = !next;
  for (const field of ['nickname','steamId']) {
    form.elements[field].required = next;
    form.elements[field].disabled = !next;
  }
  form.elements.password.autocomplete = next ? 'new-password' : 'current-password';
  submit.textContent = next ? 'Зареєструватися' : 'Увійти';
  toggle.textContent = next ? 'Маю акаунт' : 'Створити акаунт';
  status.textContent = '';
}

function update(value) {
  signedInProfile = value;
  trigger.textContent = value ? value.nickname : 'Увійти';
  trigger.hidden = false;
  form.hidden = Boolean(value);
  steamLogin.hidden = Boolean(value);
  steamLink.hidden = !value || Boolean(value.steamVerified);
  document.querySelector('#account-profile').hidden = !value;
  document.querySelector('#account-player').textContent = value
    ? value.nickname + ' · Steam ID: ' + value.steamId + (value.steamVerified ? ' · Підтверджено Steam' : '') +
      (value.steamNicknameAvailable === false ? ' · Steam тимчасово не надав нік' : '')
    : '';
  window.dispatchEvent(new Event('gaming-hub-profile'));
}

trigger.addEventListener('click', () => {
  if (!signedInProfile) setMode(false);
  else status.textContent = '';
  dialog.showModal();
});
document.querySelector('#close-account').addEventListener('click', () => dialog.close());
toggle.addEventListener('click', () => setMode(!registering));
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  toggle.disabled = true;
  status.textContent = 'Зачекай…';
  try {
    const payload = Object.fromEntries(new FormData(form));
    if (!registering) { delete payload.nickname; delete payload.steamId; }
    update(await request({...payload, action: registering ? 'register' : 'login'}));
    form.reset();
    status.textContent = 'Ти увійшов у свій акаунт.';
    logout.focus();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submit.disabled = false;
    toggle.disabled = false;
  }
});
logout.addEventListener('click', async () => {
  logout.disabled = true;
  try {
    update(await request({action:'logout'}));
    setMode(false);
    status.textContent = 'Ти вийшов з акаунта.';
    form.elements.username.focus();
  } catch (error) {
    status.textContent = error.message;
  } finally { logout.disabled = false; }
});
const steamMessages = {
  cancel:'Вхід або прив’язку через Steam скасовано.',
  retry:'Не вдалося завершити дію через Steam. Спробуй ще раз.',
  linked:'Steam прив’язано. Твої лобі та записи доступні через обидва способи входу.',
  'link-login':'Увійди у свій парольний акаунт Gaming Hub, щоб прив’язати Steam.',
  'link-conflict':'Цей Steam або твій акаунт Gaming Hub уже має іншу прив’язку.'
};
request().then(update).catch(() => { trigger.hidden = false; }).finally(() => {
  if (!Object.hasOwn(steamMessages,steamResult)) return;
  if (!dialog.open) dialog.showModal();
  status.textContent = steamMessages[steamResult];
});
