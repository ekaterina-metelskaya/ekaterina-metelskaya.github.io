import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'

const key = 'em-analytics-v2'
const google = 'https://www.googletagmanager.com/gtag/js?id=G-QF1XHVLY6B'
const yandex = 'https://mc.yandex.ru/metrika/tag.js?id=113747202'

// Execute the actual browser scripts with both remote downloads under test control.
function visit(stored = {}, host = 'metelskaya.design') {
  const scripts = [], policies = [], calls = [], events = {}
  const addEventListener = (name, fn) => (events[name] ||= []).push(fn)
  const emit = (name, event) => events[name]?.forEach(fn => fn(event))
  const node = () => ({dataset:{}, classList:new Set(), addEventListener, focus(){}, remove(){}})
  const banner = {...node(), hidden:true, querySelector:node}
  const opener = () => ({...node(), addEventListener(name,fn){ this[name] = fn }})
  const settings = opener(), shortcut = opener(), skip = node()
  const controls = [banner, settings, shortcut, node(), node()]
  for (const el of [settings,shortcut,skip]) el.focus = () => { document.activeElement = el }
  const cookies = new Set()
  const document = {
    addEventListener, head:{append:el=>(el.src ? scripts : policies).push(el)}, createElement:node,
    querySelector: s => ({'[data-consent]':banner, '.cover':node(), '.skip[data-consent-open]':shortcut, 'a.skip':skip})[s] || null,
    querySelectorAll: s => s === '[data-consent-open]' ? [shortcut,settings] : s.includes('[data-consent-choice]') ? controls : [],
    documentElement:{lang:'ru',scrollHeight:2000},
    get cookie(){ return [...cookies].map(k=>k+'=value').join('; ') },
    set cookie(value){ if (value.includes('Max-Age=0')) cookies.delete(value.split('=')[0]) }
  }
  const storage = data => Object.assign(data, {
    getItem:k=>data[k] ?? null,
    setItem:(k,v)=>{data[k]=v},
    removeItem:k=>{delete data[k]}
  })
  const localStorage = storage({...stored}), sessionStorage = storage({})
  const location = new URL('https://' + host + '/cases/dispatch.html')
  let reloads = 0
  location.reload = () => reloads++
  const ctx = createContext({
    location, document, addEventListener, localStorage, sessionStorage,
    innerHeight:500, scrollY:0, requestAnimationFrame:fn=>fn(),
    ym:(...args)=>calls.push(args)
  })
  ctx.window = ctx
  for (const name of ['analytics','consent']) {
    const path = new URL('../scripts/'+name+'.js',import.meta.url)
    runInContext(readFileSync(path,'utf8'),ctx,{filename:name+'.js'})
  }
  const click = selector => {
    const el = {matches:s=>s===selector, closest:()=>null, classList:[]}
    emit('click',{isTrusted:true,target:{closest:s=>s==='a, button'?el:null}})
  }
  const choose = value => emit('click',{target:{closest:s=>s==='[data-consent-choice]'?{dataset:{consentChoice:value}}:null}})
  const gtag = () => Array.from(ctx.dataLayer || [], row=>Array.from(row))
  return {ctx, scripts, calls, gtag, choose, click, emit, banner, localStorage, sessionStorage,
    policies, controls, cookies, shortcut, skip, settings, get reloads(){return reloads}}
}

test('Переход к аналитике доступен до выбора, а фокус возвращается к навигации или в футер', () => {
  const {ctx,shortcut,skip,settings,banner,emit,choose} = visit()
  assert.equal(shortcut.hidden,false)
  shortcut.click()
  emit('keydown',{key:'Escape'})
  assert.equal(ctx.document.activeElement,shortcut)
  shortcut.click()
  choose('denied')
  assert.equal(shortcut.hidden,true)
  assert.equal(ctx.document.activeElement,skip)
  settings.click()
  assert.equal(banner.hidden,false)
  emit('keydown',{key:'Escape'})
  assert.equal(ctx.document.activeElement,settings)
  assert.equal(banner.hidden,true)
  for (const value of ['granted','denied']) assert.equal(visit({[key]:value}).shortcut.hidden,true)
})

test('Нет согласия, старое согласие только на GA4 или отказ — оба счётчика молчат', () => {
  for (const stored of [{}, {'em-analytics':'granted'}, {[key]:'denied'}, {[key]:'unknown'}]) {
    const page = visit(stored)
    page.click('.cv')
    assert.equal(page.banner.hidden,stored[key]==='denied')
    page.choose('denied')
    assert.equal(page.scripts.length,0)
    assert.deepEqual(page.calls,[])
    assert.deepEqual(page.gtag(),[])
  }
  assert.equal(visit({[key]:'granted'},'localhost').scripts.length,0)
})

test('GA4 и Метрика получают события только после согласия и инициализации', () => {
  const page = visit()
  page.click('.cv')
  page.choose('granted')
  assert.deepEqual(page.scripts.map(s=>s.src),[google,yandex])
  page.click('.plugin-link')
  assert.deepEqual(page.calls,[])
  page.scripts.forEach(s=>s.onload())
  const ga = page.gtag()
  assert.equal(ga[0][2].ad_storage,'denied')
  assert.equal(ga[0][2].ad_user_data,'denied')
  assert.equal(ga[0][2].ad_personalization,'denied')
  assert.equal(ga[1][2].analytics_storage,'granted')
  assert.equal(ga.find(row=>row[0]==='config')[1],'G-QF1XHVLY6B')
  assert.equal(page.calls[0][0],113747202)
  assert.equal(page.calls[0][1],'init')
  assert.ok(page.calls[0][2].webvisor && page.calls[0][2].clickmap)
  assert.ok(page.calls.some(row=>row[2]==='plugin_click'))
  assert.ok(ga.some(row=>row[1]==='plugin_click'))
  assert.ok(!page.calls.some(row=>row[2]==='cv_click'))
  assert.ok(!ga.some(row=>row[1]==='cv_click'))
  page.ctx.scrollY=1500
  page.emit('scroll')
  page.emit('scroll')
  for (const depth of [25,50,75,90]) {
    assert.equal(page.calls.filter(row=>row[2]==='scroll_depth_'+depth).length,1)
  }
})

test('Отзыв при загрузке отменяет инициализацию и отбрасывает события из очереди', () => {
  const page = visit({[key]:'granted'})
  page.click('.cv')
  page.choose('denied')
  page.scripts.forEach(s=>s.onload())
  assert.deepEqual(page.calls,[])
  assert.ok(!page.gtag().some(row=>row[0]==='config'))
  assert.equal(page.reloads,1)
  const fresh = visit({[key]:page.localStorage.getItem(key)})
  fresh.choose('granted')
  fresh.scripts.forEach(s=>s.onload())
  assert.equal(fresh.calls[0][1],'init')
  assert.ok(!page.calls.some(row=>row[2]==='cv_click'))
  assert.ok(!page.gtag().some(row=>row[1]==='cv_click'))
  assert.ok(!fresh.calls.some(row=>row[2]==='cv_click'))
  assert.ok(!fresh.gtag().some(row=>row[1]==='cv_click'))
})

test('Изменение в другой вкладке и возврат из кэша учитывают актуальный выбор', () => {
  const page = visit({[key]:'granted'})
  page.scripts.forEach(s=>s.onload())
  page.localStorage.setItem(key,'denied')
  page.emit('storage',{key})
  page.click('.cv')
  assert.equal(page.calls.at(-1)[1],'destruct')
  assert.equal(page.ctx['ga-disable-G-QF1XHVLY6B'],true)
  assert.equal(page.gtag().at(-1)[2].analytics_storage,'denied')
  assert.equal(page.reloads,1)
  const restored = visit({[key]:'denied'})
  restored.localStorage.setItem(key,'granted')
  restored.emit('pageshow',{persisted:true})
  restored.scripts.forEach(s=>s.onload())
  assert.equal(restored.gtag().filter(row=>row[0]==='config').length,1)
  assert.equal(restored.calls.filter(row=>row[1]==='init').length,1)
  restored.localStorage.setItem(key,'denied')
  restored.emit('pageshow',{persisted:true})
  assert.equal(restored.reloads,1)
})

test('Баннер и настройки исключены из карты кликов до загрузки Метрики', () => {
  const page = visit()
  for (const el of page.controls) assert.ok(el.classList.has('ym-disable-clickmap'))
  assert.equal(page.scripts.length,0)
})

test('Быстрый отзыв блокирует отложенные отправки, повторное согласие начинает чистую загрузку', () => {
  const page = visit({[key]:'denied'})
  assert.equal(page.policies.length,0)
  page.choose('granted')
  assert.equal(page.reloads,0)
  page.scripts.forEach(s=>s.onload())
  page.ctx.scrollY=1500
  page.emit('scroll')
  page.choose('denied')
  assert.equal(page.reloads,1)
  assert.equal(page.policies.length,1)
  assert.equal(page.policies[0].httpEquiv,'Content-Security-Policy')
  assert.match(page.policies[0].content,/connect-src 'self';/)
  assert.match(page.policies[0].content,/img-src 'self' data: blob:;/)
  page.click('.cv')
  assert.ok(!page.gtag().some(row=>row[1]==='cv_click'))
  const fresh = visit({[key]:page.localStorage.getItem(key)})
  assert.equal(fresh.reloads,0)
  assert.equal(fresh.scripts.length,0)
  fresh.choose('granted')
  assert.equal(fresh.localStorage.getItem(key),'granted')
  assert.deepEqual(fresh.scripts.map(s=>s.src),[google,yandex])
  assert.equal(fresh.policies.length,0)
})

test('Отзыв очищает cookie и оба хранилища Метрики, сохраняя отказ и посторонние данные', () => {
  const page = visit({[key]:'granted'})
  page.scripts.forEach(s=>s.onload())
  for (const name of ['_ga','_ga_QF1XHVLY6B','_ym_uid','mdd','mdd_other','language']) page.cookies.add(name)
  const names = ['_ym113747202_lsid','_ym113747202:0_reqNum','_ym113747202_lastHit','_ym_synced','_ym_retryReqs']
  for (const name of [...names,'theme']) page.localStorage.setItem(name,'1')
  page.sessionStorage.setItem('__ym_tab_guid','id')
  page.sessionStorage.setItem('tab','projects')
  page.choose('denied')
  assert.deepEqual([...page.cookies],['mdd_other','language'])
  for (const name of names) assert.equal(page.localStorage.getItem(name),null)
  assert.equal(page.sessionStorage.getItem('__ym_tab_guid'),null)
  const fresh = visit({[key]:page.localStorage.getItem(key),_ym_retryReqs:'late'})
  assert.equal(fresh.localStorage.getItem('_ym_retryReqs'),null)
  assert.equal(page.localStorage.getItem(key),'denied')
  assert.equal(page.localStorage.getItem('theme'),'1')
  assert.equal(page.sessionStorage.getItem('tab'),'projects')
})

test('При ошибке записи отзыва старое разрешение удаляется, а данные вкладки очищаются', () => {
  const page = visit({[key]:'granted'})
  page.scripts.forEach(s=>s.onload())
  page.localStorage.setItem = () => { throw new Error('Quota exceeded') }
  page.sessionStorage.setItem('__ym_tab_guid','id')
  page.choose('denied')
  assert.equal(page.localStorage.getItem(key),null)
  assert.equal(page.sessionStorage.getItem('__ym_tab_guid'),null)
  assert.equal(page.reloads,1)
  assert.equal(page.ctx['ga-disable-G-QF1XHVLY6B'],true)
})

test('Блокировка одного из счётчиков не мешает работе другого', () => {
  for (const failed of [0,1]) {
    const page = visit({[key]:'granted'})
    page.scripts[failed].onerror()
    page.scripts[1-failed].onload()
    page.click('.cv')
    assert.equal(page.calls.some(row=>row[2]==='cv_click'), failed===0)
    assert.equal(page.gtag().some(row=>row[1]==='cv_click'), failed===1)
  }
})

test('Согласие не отменяет отдельное отключение Google Analytics в браузере', () => {
  const page = visit()
  page.ctx['ga-disable-G-QF1XHVLY6B'] = true
  page.choose('granted')
  assert.deepEqual(page.scripts.map(s=>s.src),[yandex])
  page.scripts[0].onload()
  page.click('.cv')
  assert.equal(page.calls.at(-1)[2],'cv_click')
  assert.ok(!page.gtag().some(row=>row[0]==='config' || row[0]==='event'))
})
