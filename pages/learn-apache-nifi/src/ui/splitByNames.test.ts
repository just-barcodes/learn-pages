import { describe, expect, it } from 'vitest'
import { splitByNames } from './splitByNames'

describe('splitByNames', () => {
  it('puts each listed name at an odd index', () => {
    expect(splitByNames('ListSFTP on node-1 listed them', ['ListSFTP', 'node-1'])).toEqual([
      '',
      'ListSFTP',
      ' on ',
      'node-1',
      ' listed them',
    ])
  })

  it('leaves a word that is not in the list as prose', () => {
    expect(splitByNames('node-1 listed them', ['node-1'])).toEqual(['', 'node-1', ' listed them'])
  })

  it('matches a dot literally', () => {
    expect(splitByNames('siteXid and site.id', ['site.id'])).toEqual(['siteXid and ', 'site.id', ''])
  })

  it('returns the text whole for no names', () => {
    expect(splitByNames('node-1 listed them', [])).toEqual(['node-1 listed them'])
  })
})
