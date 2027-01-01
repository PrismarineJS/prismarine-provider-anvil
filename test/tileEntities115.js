/* eslint-env mocha */

const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const nbt = require('prismarine-nbt')
const { Vec3 } = require('vec3')
const prismarineProviderAnvil = require('../')

describe('1.14-1.17 Level.TileEntities block entity loading and saving', function () {
  this.timeout(30 * 1000)

  it('associates 1.15 oak_sign Level.TileEntities with blocks at negative chunk coordinates', () => {
    const version = '1.15.2'
    const Chunk = require('prismarine-chunk')(version)
    const Block = require('prismarine-block')(version)
    const { nbtChunkToPrismarineChunk, prismarineChunkToNbt } = prismarineProviderAnvil.chunk(version)

    const sourceChunk = new Chunk()
    const signPos = new Vec3(5, 63, 13)
    const signBlock = Block.fromString('minecraft:oak_sign[rotation=0,waterlogged=false]', 1)
    sourceChunk.setBlock(signPos, signBlock)

    const rawNbt = prismarineChunkToNbt(sourceChunk, 10, -5)
    rawNbt.value.Level.value.TileEntities = nbt.list(nbt.comp([
      {
        keepPacked: nbt.byte(0),
        x: nbt.int(165),
        y: nbt.int(63),
        z: nbt.int(-67),
        id: nbt.string('minecraft:sign'),
        Color: nbt.string('black'),
        Text1: nbt.string('{"text":""}'),
        Text2: nbt.string('{"text":"No Fishing"}'),
        Text3: nbt.string('{"text":"On the Dock"}'),
        Text4: nbt.string('{"text":""}')
      }
    ]))

    const loaded = nbtChunkToPrismarineChunk(rawNbt)
    const loadedBlock = loaded.getBlock(signPos)
    assert.strictEqual(loadedBlock.name, 'oak_sign')
    assert.ok(loadedBlock.entity, 'expected sign block.entity to be populated')
    assert.strictEqual(loadedBlock.blockEntity.id, 'minecraft:sign')
    assert.strictEqual(loadedBlock.blockEntity.x, 165)
    assert.strictEqual(loadedBlock.blockEntity.y, 63)
    assert.strictEqual(loadedBlock.blockEntity.z, -67)
    assert.strictEqual(loadedBlock.signText, '\nNo Fishing\nOn the Dock')
  })

  it('round-trips 1.15 sign text through Anvil.save and Anvil.load', async () => {
    const version = '1.15.2'
    const Chunk = require('prismarine-chunk')(version)
    const Block = require('prismarine-block')(version)
    const Anvil = prismarineProviderAnvil.Anvil(version)
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'anvil-115-sign-'))

    try {
      const chunk = new Chunk()
      const pos = new Vec3(10, 62, 2)
      const sign = Block.fromString('minecraft:oak_sign[rotation=4,waterlogged=false]', 1)
      sign.setSignText('Hop in for\na fast ride\nto camp!')
      chunk.setBlock(pos, sign)

      const anvil = new Anvil(tmpDir)
      await anvil.save(10, -4, chunk)
      await anvil.close()

      const reader = new Anvil(tmpDir)
      const reloaded = await reader.load(10, -4)
      await reader.close()

      const reloadedSign = reloaded.getBlock(pos)
      assert.strictEqual(reloadedSign.name, 'oak_sign')
      assert.strictEqual(reloadedSign.signText, 'Hop in for\na fast ride\nto camp!')
      assert.strictEqual(reloadedSign.blockEntity.x, 170)
      assert.strictEqual(reloadedSign.blockEntity.y, 62)
      assert.strictEqual(reloadedSign.blockEntity.z, -62)
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })
})
