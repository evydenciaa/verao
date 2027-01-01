type Controller = { destroy(): void }
interface YouTube {
  Player: new (
    frame: HTMLIFrameElement,
    config: {
      events: {
        onReady: () => void
        onStateChange: (e: { data: number }) => void
        onError: (e: { data: number }) => void
        onAutoplayBlocked: () => void
      }
    },
  ) => Controller
}
declare global {
  interface Window {
    YT?: YouTube
    onYouTubeIframeAPIReady?: () => void
  }
}
let pending: Promise<YouTube> | undefined
function youtube() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  return (pending ??= new Promise<YouTube>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!)
    s.onerror = () => {
      pending = undefined
      s.remove()
      reject(new Error('API indisponível'))
    }
    document.head.append(s)
  }))
}
export function setupVideo(
  dialog: HTMLDialogElement,
  trigger: HTMLElement,
  open: (d: HTMLDialogElement) => void,
) {
  const box = dialog.querySelector<HTMLElement>('#frame')!
  const status = dialog.querySelector<HTMLElement>('#film-status')!
  const retry = dialog.querySelector<HTMLButtonElement>('#retry')!
  const caption = dialog.querySelector<HTMLElement>('.film-info p')!
  const direct = dialog.querySelector<HTMLAnchorElement>('.film-info a')!
  const original = caption.textContent
  let movie: string | undefined
  let active = trigger.dataset.video!
  let controller: Controller | undefined, timeout: number
  function stop() {
    clearTimeout(timeout)
    controller?.destroy()
    controller = undefined
    const native = box.querySelector('video')
    if (native) {
      native.pause()
      native.removeAttribute('src')
      native.load()
    }
    box.replaceChildren()
  }
  function play() {
    stop()
    retry.hidden = true
    status.textContent = 'Abrindo o vídeo…'
    if (movie) {
      const player = document.createElement('video')
      player.controls = true
      player.playsInline = true
      player.setAttribute('aria-label', caption.textContent || 'Vídeo do destino')
      player.onplaying = () => {
        if (player.isConnected) status.textContent = ''
      }
      player.onerror = () => {
        if (!player.isConnected) return
        status.textContent = 'O vídeo não abriu. Tente novamente ou abra o arquivo original.'
        retry.hidden = false
      }
      box.append(player)
      player.src = movie
      void player.play().catch(() => {
        if (player.isConnected && !player.error) status.textContent = 'Toque no vídeo para começar.'
      })
      return
    }
    const frame = document.createElement('iframe')
    frame.title = 'Vídeo de ' + document.querySelector('h1')!.textContent
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; web-share'
    frame.allowFullscreen = true
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    const params = new URLSearchParams({
      autoplay: '1',
      playsinline: '1',
      fs: '1',
      controls: '1',
      rel: '0',
      enablejsapi: '1',
      origin: location.origin,
    })
    frame.src = 'https://www.youtube-nocookie.com/embed/' + active + '?' + params
    function update(message: string, again = false) {
      if (!frame.isConnected || !dialog.open) return
      clearTimeout(timeout)
      status.textContent = message
      retry.hidden = !again
    }
    box.append(frame)
    timeout = window.setTimeout(
      () => update('Se o vídeo não abrir, tente novamente ou use o link do YouTube.', true),
      13000,
    )
    // A reprodução continua pelo iframe mesmo quando o navegador bloqueia a API.
    youtube()
      .then((api) => {
        if (!frame.isConnected || !dialog.open) return
        controller = new api.Player(frame, {
          events: {
            onReady: () => update(''),
            onStateChange: (e) => {
              if (e.data === 1) update('')
            },
            onAutoplayBlocked: () => update('Toque no botão de reprodução do vídeo para começar.'),
            onError: (e) =>
              update(
                [101, 150].includes(e.data)
                  ? 'O canal permite assistir somente pelo YouTube.'
                  : e.data === 100
                    ? 'Este vídeo não está disponível no YouTube.'
                    : 'O vídeo não abriu neste navegador. Tente de novo ou abra o YouTube.',
                true,
              ),
          },
        })
      })
      .catch(() => update('Se necessário, toque no botão de reprodução do vídeo.', true))
  }
  function show(id: string, label: string, source?: string) {
    movie = source
    direct.querySelector('span')!.textContent = movie ? 'Abrir vídeo original' : 'Abrir no YouTube'
    active = id
    caption.textContent = label
    direct.href = movie || 'https://www.youtube.com/watch?v=' + id
    if (!dialog.open) open(dialog)
    for (const b of dialog.querySelectorAll<HTMLElement>('[data-film]')) {
      const current = b.dataset.key === (movie || active)
      b.setAttribute('aria-pressed', String(current))
      if (current) b.scrollIntoView({ block: 'nearest', inline: 'center' })
    }
    play()
  }
  trigger.onclick = () => show(trigger.dataset.video!, original, trigger.dataset.fileClip)
  for (const clip of document.querySelectorAll<HTMLAnchorElement>('a[data-clip],a[data-movie]')) {
    clip.onclick = (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      show(clip.dataset.clip || '', clip.dataset.caption!, clip.dataset.movie)
    }
  }
  const topics = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[data-clip],a[data-movie]'))
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-film]')) {
    b.onclick = () => {
      if (b.dataset.key === (trigger.dataset.fileClip || trigger.dataset.video))
        show(trigger.dataset.video!, original, trigger.dataset.fileClip)
      else {
        const topic = topics.find((a) => (a.dataset.clip || a.dataset.movie) === b.dataset.key)
        if (topic) show(topic.dataset.clip || '', topic.dataset.caption!, topic.dataset.movie)
      }
    }
  }
  retry.onclick = play
  dialog.addEventListener('close', stop)
  window.addEventListener('pagehide', stop)
}
