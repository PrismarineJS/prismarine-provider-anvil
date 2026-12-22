/* eslint-env mocha */

const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const nbt = require('prismarine-nbt')
const RegionFile = require('../src/region')
const AnvilFactory = require('../src/anvil')

describe('RegionFile and Anvil edge cases', function () {
  let tmpDir

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'anvil-edge-'))
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('recovers write queue after an out-of-bounds write error and writes exact 4+length bytes', async () => {
    const mcaPath = path.join(tmpDir, 'r.0.0.mca')
    const region = new RegionFile(mcaPath)
    await region.initialize()

    const sampleNbt = nbt.comp({ Level: nbt.comp({ xPos: nbt.int(0), zPos: nbt.int(0) }) })
    await assert.rejects(() => region.write(99, 0, sampleNbt), /out of bounds/)

    // Subsequent valid writes must still succeed without deadlocking this.q
    await region.write(0, 0, sampleNbt)
    const loaded = await region.read(0, 0)
    assert.strictEqual(loaded.value.Level.value.xPos.value, 0)
    await region.close()
  })

  it('pads a truncated 4096-byte region header file to two full sectors on initialize', async () => {
    const mcaPath = path.join(tmpDir, 'r.0.0.mca')
    fs.writeFileSync(mcaPath, Buffer.alloc(4096, 0))
    const region = new RegionFile(mcaPath)
    await region.initialize()
    assert.strictEqual(region.sectorFree.length, 2)
    assert.strictEqual(fs.statSync(mcaPath).size, 8192)
    await region.close()
  })

  it('keeps cached region handles usable after getAllChunksInRegion', async () => {
    const Anvil = AnvilFactory('1.16.4')
    const Chunk = require('prismarine-chunk')('1.16.4')
    const { Vec3 } = require('vec3')

    const anvil = new Anvil(tmpDir)
    const chunk = new Chunk()
    chunk.setBlockType(new Vec3(0, 50, 0), 1)
    await anvil.save(0, 0, chunk)

    const all = await anvil.getAllChunksInRegion(0, 0)
    assert.strictEqual(all.length, 1)

    // Subsequent load and close must not fail with closed FileHandle
    const reloaded = await anvil.load(0, 0)
    assert.strictEqual(reloaded.getBlockType(new Vec3(0, 50, 0)), 1)
    await anvil.close()
  })
})
