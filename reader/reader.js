const $ = selector => document.querySelector(selector)
const all = selector => Array.from(document.querySelectorAll(selector))
const body = document.body, nav = $('nav'), query = $('#query')
const articles = all('article'), toc = all('#toc a')
const dialog = $('dialog')
const compact = matchMedia('(max-width: 960px)')
let current, markers = [], lastPage
const key = 'from-data-to-decisions:'
function load(name) {
  try { return localStorage.getItem(key + name) } catch { return null }
}
function remember(name, value) {
  try { localStorage.setItem(key + name, value) } catch {}
}

function theme(dark) {
  body.classList.toggle('dark', dark)
  $('#theme').setAttribute('aria-pressed', String(dark))
  $('#theme').textContent = dark ? '주간' : '야간'
}
theme(load('theme') === 'dark')
$('#theme').onclick = () => {
  theme(!body.classList.contains('dark'))
  remember('theme', body.classList.contains('dark') ? 'dark' : 'light')
}
const sizes = [18, 21, 24, 16]
let size = Math.max(0, sizes.indexOf(Number(load('size'))))
function resize() {
  body.style.setProperty('--size', sizes[size] + 'px')
  $('#font').title = '글자 크기 변경 (현재 ' + sizes[size] + 'px)'
}
resize()
$('#font').onclick = () => {
  size = (size + 1) % sizes.length
  resize()
  remember('size', sizes[size])
}

function menu(open) {
  body.classList.toggle('open', open)
  $('#toggle').setAttribute('aria-expanded', String(open))
  $('main').inert = open
  if (open && !query.value) {
    const link = $('#toc .active')
    nav.scrollTop = link ? Math.max(0, link.offsetTop - 160) : 0
  }
}
$('#toggle').onclick = () => menu(!body.classList.contains('open'))
compact.addEventListener('change', () => menu(false))
document.addEventListener('click', event => {
  if (event.target.closest('a[href^="#"]')) {
    menu(false)
    if (event.target.closest('a').hash === location.hash) show()
  } else if (!event.target.closest('nav,header') && body.classList.contains('open')) menu(false)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !dialog.open && body.classList.contains('open') && !query.value) {
    menu(false)
    $('#toggle').focus()
  }
})

// Use page-relative fragments so editing a chapter leaves later search links intact.
const index = []
for (const article of articles) {
  let page = article.dataset.start, ordinal = 0
  for (const el of article.querySelectorAll('h1,h2,h3,small,p,aside,code')) {
    if (el.matches('small')) { page = el.id.slice(1); ordinal = 0; continue }
    if (!el.matches('h1')) el.id = 'p' + page + '-s' + ++ordinal
    const text = el.textContent.trim().replace(/\s+/g, ' ')
    index.push({page, id: el.id || 'p' + page, text, lower: text.toLowerCase()})
  }
}
function search() {
  const q = query.value.trim().toLowerCase(), results = $('#results')
  results.replaceChildren()
  $('#toc').hidden = !!q
  $('#status').textContent = ''
  nav.scrollTop = 0
  if (!q) return
  const number = q.match(/^(\d{1,3})\s*쪽?$/)
  const target = number && document.getElementById('p' + Number(number[1]))
  if (target) {
    const jump = document.createElement('a')
    jump.href = '#' + target.id
    jump.textContent = target.id.slice(1) + '쪽으로 바로 가기 →'
    jump.className = 'jump'
    results.append(jump)
  }
  let count = 0
  for (const item of index) {
    const k = item.lower.indexOf(q)
    if (k < 0) continue
    const link = document.createElement('a'), label = document.createElement('span')
    const hit = document.createElement('mark')
    hit.textContent = item.text.slice(k, k + q.length)
    label.append(item.page + '쪽 · ', k > 18 ? '…' : '', item.text.slice(Math.max(0, k - 18), k),
      hit, item.text.slice(k + q.length, k + q.length + 38))
    link.href = '#' + item.id
    link.append(label)
    results.append(link)
    count++
  }
  $('#status').textContent = count ? '검색 결과 ' + count + '건' : (target ? '' : '검색 결과가 없습니다.')
}
query.oninput = search
query.onkeydown = event => {
  if (event.key === 'Enter' && !event.isComposing) $('#results a')?.click()
}

function savePage() {
  if (!current) return
  let page = markers[0]
  for (const mark of markers) {
    if (mark.getBoundingClientRect().top > Math.max(125, innerHeight * .32)) break
    page = mark
  }
  if (page.id !== lastPage) {
    lastPage = page.id
    remember('page', lastPage)
  }
}
let pending = false
window.addEventListener('scroll', () => {
  if (!pending && current) {
    pending = true
    requestAnimationFrame(() => { pending = false; savePage() })
  }
})
function show() {
  const target = document.getElementById(location.hash.slice(1))
  current = target?.closest('article')
  for (const article of articles) article.hidden = article !== current
  $('#home').hidden = !!current
  menu(false)
  const link = current && $('#toc a[href="#p' + current.dataset.start + '"]')
  for (const item of toc) {
    item.classList.toggle('active', item === link)
    if (item === link) item.setAttribute('aria-current', 'page')
    else item.removeAttribute('aria-current')
  }
  if (!query.value) nav.scrollTop = link ? Math.max(0, link.offsetTop - 160) : 0
  if (current) {
    markers = current.querySelectorAll('small')
    if (target === markers[0]) window.scrollTo(0, 0)
    else target.scrollIntoView()
    savePage()
  } else {
    const resume = $('#resume')
    const page = document.getElementById(lastPage || load('page'))
    if (page?.matches('article small')) {
      resume.hidden = false
      resume.href = '#' + page.id
      resume.textContent = page.closest('article').querySelector('h1').textContent
      const b = document.createElement('b')
      b.textContent = page.id.slice(1) + '쪽 이어 읽기 →'
      resume.append(b)
    }
    window.scrollTo(0, 0)
  }
  document.title = (current ? current.querySelector('h1').textContent + ' · ' : '') + '데이터는 어떻게 판단이 되는가 · Sidney Yang'
}
window.addEventListener('hashchange', show)
show()

function zoom(large) {
  dialog.classList.toggle('large', large)
  $('#zoom').textContent = large ? '화면에 맞추기' : '크게 보기'
  $('.picture').scrollTo(0, 0)
}
function enlarge(img) {
  const picture = $('dialog img')
  picture.src = img.src
  picture.alt = img.alt
  dialog.showModal()
  zoom(false)
}
$('main').onclick = event => {
  if (event.target.matches('article img')) enlarge(event.target)
}
$('main').onkeydown = event => {
  if (event.target.matches('article img') && ['Enter', ' '].includes(event.key)) {
    event.preventDefault()
    enlarge(event.target)
  }
}
$('#zoom').onclick = () => zoom(!dialog.classList.contains('large'))
dialog.onclick = event => {
  if (event.target === dialog || event.target.matches('#close, img')) dialog.close()
}
