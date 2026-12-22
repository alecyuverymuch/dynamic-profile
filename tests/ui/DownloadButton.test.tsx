// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { DownloadButton } from '../../src/ui/DownloadButton'

afterEach(cleanup)

it('download link', () => {
  render(<DownloadButton />)
  const a = screen.getByRole('link', { name: /download/i })
  expect(a).toHaveAttribute('download')
  expect(a).toHaveAttribute('href', '/resume/alec-yu-resume.pdf')
})
