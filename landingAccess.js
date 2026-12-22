const login = document.querySelector("#login");
const company = login.hash === "#/login/employer";
const signIn = company ? "/#/login/employer" : "/#/login";
const links = document.querySelectorAll('a[href="' + signIn + '"]');
const registration = document.querySelector(".registerLink");
async function syncAccount() {
  let account;
  try {
    account = window.HR_SERVER
      ? (await (await fetch("/api/state")).json()).account
      : localStorage.getItem("current");
  } catch {}
  const active = account && account.startsWith("company:") === company;
  if (registration) registration.hidden = !!active;
  login.textContent = active ? "Кабинет" : "Войти";
  for (const link of links)
    link.href = active ? (company ? "/#/employer" : "/") : signIn;
}
syncAccount();
window.addEventListener("pageshow", syncAccount);
window.addEventListener("storage", syncAccount);
