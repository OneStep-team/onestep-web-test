import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'

const output = 'dist'
const files = readdirSync(output, { recursive: true })
assert.deepEqual(files.filter(file => file.endsWith('.html')), ['index.html'])
const models = files.filter(file => /\.glb$/i.test(file))
const root = 'assets/blender_lab/han_glb'
let bytes = 0
for (const [folder, count] of [['props-compact', 40], ['water-compact', 3]]) {
  const path = root + '/' + folder
  const sizes = JSON.parse(readFileSync(path + '/sizes.json', 'utf8'))
  assert.equal(Object.keys(sizes).length, count, folder)
  for (const [name, size] of Object.entries(sizes)) {
    const matches = models.filter(file => basename(file).startsWith(name + '-'))
    assert.equal(matches.length, 1, 'Missing or duplicate GLB: ' + name)
    const data = readFileSync(output + '/' + matches[0])
    assert.equal(data.length, size.compact, name)
    assert(data.equals(readFileSync(path + '/' + name + '.glb')), 'Unexpected GLB: ' + name)
    bytes += data.length
  }
}
assert.equal(models.length, 43)
console.log('Service verified:', models.length, 'compact GLBs,', bytes, 'bytes')

