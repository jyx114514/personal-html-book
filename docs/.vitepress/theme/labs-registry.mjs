// 实验组件按注册名存放在 components/<名称>.vue。
export const omicsModes = /** @type {const} */ (['signal', 'tpm', 'methyl', 'hic', 'mass', 'flux'])
export const computerModes = /** @type {const} */ (['bits', 'float', 'address', 'layout', 'stack'])

export const labs = {
  GradientDemo: { modes: [], checks: [] },
  OmicsLab: { modes: omicsModes, checks: [] },
  ComputerLab: { modes: computerModes, checks: ['scripts/verify-computer-models.mjs'] },
}
