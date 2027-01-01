import test from 'node:test'
import { mkdtempSync, cpSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

// Um repositório de teste separado mantém qualquer alteração longe do catálogo e do histórico reais.
test('entrada, revisão, contatos e importação de uma unidade em diretório isolado', (t) => {
  const folder = mkdtempSync(resolve(tmpdir(), 'verao-teste-'))
  t.after(() => {
    rmSync(folder, { recursive: true, force: true })
    rmSync(folder + '-dados', { recursive: true, force: true })
  })
  const cli = pathToFileURL(resolve('packages/cli')).href
  const publisher = pathToFileURL(resolve('packages/publishing/release.ts')).href
  cpSync('content', resolve(folder, 'content'), { recursive: true })
  cpSync('packages/design-system', resolve(folder, 'packages/design-system'), { recursive: true })
  const code = `
    import assert from 'node:assert/strict'
    import {intake} from '${cli}/intake.ts'
    import {importDraft,importBatch} from '${cli}/editor.ts'
    import {inventory,contacts} from '${cli}/research.ts'
    import {json,put,secret} from '${cli}/io.ts'
    import {approve} from '${publisher}'
    let id=intake(['https://www.parqueaquaticozacarias.com.br/','https://www.instagram.com/parqueazacarias/','https://www.facebook.com/parqueazacarias/'])
    assert.equal(id,'zacarias')
    assert.equal(intake(['https://www.instagram.com/parqueazacarias/?utm_source=test']),'zacarias')
    assert.equal(intake(['https://instagram.com/ParqueAZacarias?evlk=exemplo']),'zacarias')
    assert.ok(!JSON.stringify(json(secret(id)+'/links.json')).includes('evlk'))
    assert.throws(()=>intake(['https://www.parqueaquaticozacarias.com.br/','https://www.cascaneia.com.br/']))
    assert.throws(()=>approve('1234567890abcdef','APROVAR-1234567890abcdef'))
    const url='https://example.org/unidade'
    id=intake([url])
    inventory(id)
    assert.equal(contacts(id).last,'sem tentativa')
    contacts(id,JSON.stringify({channel:'interno',state:'rascunho'}))
    assert.equal(contacts(id).last,'rascunho')
    const fixture={...json('content/destinations/tamar-florianopolis/index.json'),id,site:url,name:'Exemplo local',sources:[url],photos:[]}
    put(secret(id)+'/draft.json',fixture)
    await assert.rejects(importDraft(id,['parques']))
    const edition=k=>json('content/editions/'+k+'.json')
    const [initial,general,special]=['site','geral','parques'].map(edition)
    await importDraft(id,['geral'])
    await importDraft(id,['geral'])
    assert.equal(edition('site').ids.length,initial.ids.length+1)
    assert.equal(edition('geral').ids.length,general.ids.length+1)
    assert.deepEqual(edition('parques'),special)
    const sitePark='https://example.net/parque-piloto'
    const park=intake([sitePark],'parque-piloto')
    const entry={...json('content/destinations/agua-show-park/index.json'),id:park,name:'Parque de teste',photos:[],site:sitePark,sources:[sitePark]}
    put(secret(park)+'/draft.json',{...entry,city:'Município desconhecido'})
    await assert.rejects(importDraft(park,['auto']),/mapa/)
    assert.deepEqual(edition('parques'),special)
    put(secret(park)+'/draft.json',entry)
    const added=await importDraft(park,['auto'])
    assert.deepEqual(added.editions,['site','geral','parques'])
    const repeated=await importDraft(park,['auto'])
    assert.deepEqual(repeated.changes,[])
    assert.deepEqual(edition('parques').ids,[...special.ids,park])
    assert.deepEqual(edition('geral').ids,[...general.ids,id,park])
    assert.equal(edition('parques').number,special.number+1)
    const batch=['lote-a','lote-b']
    for(const key of batch){
      const site='https://example.org/'+key
      intake([site],key)
      put(secret(key)+'/draft.json',{...fixture,id:key,site,sources:[site],name:key})
    }
    const before=edition('geral')
    await assert.rejects(importBatch([...batch,'sem-rascunho'],['auto']))
    assert.deepEqual(edition('geral'),before)
    await importBatch(batch,['auto'])
    assert.deepEqual(edition('geral').ids,[...before.ids,...batch])
    assert.equal(edition('geral').number,before.number+1)
    for(const key of batch)assert.equal(json('content/seeds.json')[key],'https://example.org/'+key)
    assert.ok((await importBatch(batch,['auto'])).every(x=>x.changes.length===0))
  `
  execFileSync(
    process.execPath,
    ['--import', import.meta.resolve('tsx'), '--input-type=module', '-e', code],
    { cwd: folder, env: { ...process.env, VERAO_PRIVATE: folder + '-dados' }, stdio: 'inherit' },
  )
})
