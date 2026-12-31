import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'

const key = 'em-analytics-v2'
const google = 'https://www.googletagmanager.com/gtag/js?id=G-QF1XHVLY6B'
const yandex = 'https://mc.yandex.ru/metrika/tag.js?id=113747202'

// Execute the actual browser scripts with both remote downloads under test control.
function visit(stored = {}, host = 'metelskaya.design') {
  const scripts = [], calls = [], events = {}
  const addEventListener = (name, fn) => (events[name] ||= []).push(fn)
  const emit = (name, event) => events[name]?.forEach(fn => fn(event))
  const node = () => ({dataset:{}, addEventListener, focus(){}, remove(){}})
  const banner = {...node(), hidden:true, querySelector:node}
  const document = {
    addEventListener, head:{append:el=>scripts.push(el)}, createElement:node,
    querySelector: s => s === '[data-consent]' ? banner : s === '.cover' ? node() : null,
    querySelectorAll: () => [],
    documentElement:{lang:'ru',scrollHeight:2000}, cookie:''
  }
  const localStorage = {
    getItem:k=>stored[k] ?? null,
    setItem:(k,v)=>{stored[k]=v}
  }
  const ctx = createContext({
    location:new URL('https://' + host + '/cases/dispatch.html'), document, addEventListener, localStorage,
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
  return {ctx, scripts, calls, gtag, choose, click, emit, banner, localStorage}
}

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
  page.choose('granted')
  assert.equal(page.scripts.length,2)
  assert.equal(page.calls[0][1],'init')
  assert.ok(!page.calls.some(row=>row[2]==='cv_click'))
  assert.ok(!page.gtag().some(row=>row[1]==='cv_click'))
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
  page.localStorage.setItem(key,'granted')
  page.emit('pageshow',{persisted:true})
  assert.equal(page.gtag().filter(row=>row[0]==='config').length,1)
  assert.equal(page.calls.filter(row=>row[1]==='init').length,2)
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
