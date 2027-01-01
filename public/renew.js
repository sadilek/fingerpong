// An update removes the files of the version before. For some minutes after it, a browser may
// still show the old page from its memory and ask for them in vain. Loading anew gets the new
// page. This file keeps its name in every version, so it is always there.
function renew({ target }) {
  if (!(target instanceof HTMLScriptElement || target instanceof HTMLLinkElement)) return;
  removeEventListener('error', renew, true);
  const last = Number(sessionStorage.getItem('fingerpong.renewed'));
  sessionStorage.setItem('fingerpong.renewed', String(Date.now()));
  // If that was not enough, it tries again, but not all the time.
  setTimeout(() => location.reload(), Date.now() - last < 30_000 ? 10_000 : 0);
}

addEventListener('error', renew, true);
// By then the program has started. If the finger tracking is missing, it says so itself.
addEventListener('DOMContentLoaded', () => removeEventListener('error', renew, true));
