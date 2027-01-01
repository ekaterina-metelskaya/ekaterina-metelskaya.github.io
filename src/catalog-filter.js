// Inlined after the cards so hidden projects never wait for the deferred site script.
(() => {
  const catalog = document.querySelector('.catalog')
  if (!catalog) return
  let tag = new URLSearchParams(location.search).get('tag')?.trim()
  // A link copied from the script-free index can also open with scripts enabled.
  if (!tag && location.hash.startsWith('#tag-')) {
    const id = location.hash.slice(1)
    const link = Array.from(catalog.querySelectorAll('[data-filter]')).find(a => a.dataset.filter === id)
    tag = link?.textContent.slice(1)
  }
  if (tag) {
    const key = '#' + tag.toLowerCase()
    const selected = Array.from(catalog.querySelectorAll('.tags a'))
      .find(link => link.textContent.toLowerCase() === key)
    const label = selected?.textContent
    const alternate = document.querySelector('.langs a')
    alternate.href = alternate.href.split('?')[0] + '?tag=' + (selected?.dataset.altTag || encodeURIComponent(tag))
    const matches = Array.from(catalog.querySelectorAll('[data-project]')).filter(card =>
      Array.from(card.querySelectorAll('.tags a')).some(a => a.textContent === label))
    const filter = catalog.querySelector('.filter')
    const heading = catalog.querySelector('h1')
    const t = filter.dataset
    heading.textContent = t.heading
    filter.prepend(heading)
    filter.querySelector('p').textContent = label || t.empty.replace('%s', () => tag)
    filter.hidden = false
    catalog.classList.add('filtered')
    catalog.replaceChildren(filter, ...matches)
    document.title = [label || t.none, t.heading, t.name].join(' · ')
  }
})()
