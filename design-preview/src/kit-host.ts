const S = {
  lang: document.documentElement.lang,
  nodes: () => document.querySelectorAll('.tone,.spec-shape'),
  toast: (message: string) => {
    const hint = document.querySelector('output.notice')!
    hint.textContent = message
    hint.animate([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], {
      duration: 1800,
    })
  },
}
