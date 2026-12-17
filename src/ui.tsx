import { download, embedded } from './android'
import React, { useState, useEffect, useRef } from 'react'
import { X, Check, MapPin, Phone, ChevronRight, Paperclip } from 'lucide-react'
import { ids, phone, type Row } from './domain'
import * as st from './store'
export type UI = {
  s: Row
  p: Row
  i: number
  today: string
  date: string
  setDate: (d: string) => void
  go: (tab: string, sub?: string) => void
  open: (title: string, body: React.ReactNode) => void
  close: () => void
  save: (k: string, d?: Row, rev?: number) => Promise<string>
  add: (k: string, x?: Row) => void
}
export function Avatar({ i }: { i: number }) {
  return (
    <svg className="avatar" viewBox="0 0 44 44" aria-hidden>
      <circle cx="22" cy="22" r="22" fill={['#ffc993', '#a7d8cd', '#c5c8ed'][i]} />
      <clipPath id={'clip' + i}>
        <circle cx="22" cy="22" r="22" />
      </clipPath>
      <g clipPath={'url(#clip' + i + ')'}>
        <ellipse cx="22" cy="46" rx="17" ry="13" fill={['#be4b26', '#205850', '#445393'][i]} />
        <rect x="18" y="27" width="8" height="10" rx="4" fill="#bf744e" />
        <rect
          x="11"
          y="9"
          width="22"
          height="24"
          rx="10"
          fill={['#d88b57', '#efa56a', '#c57a4f'][i]}
        />
        <path
          fill="#202929"
          d={
            [
              'M11 22Q4 8 17 7Q26 0 34 10L32 21L29 14Q15 10 11 22',
              'M11 23Q5 12 12 11Q10 5 18 7Q22 1 27 7Q38 6 33 22L30 15Q25 18 15 14Z',
              'M11 20Q4 8 18 6Q28 2 34 9L32 21L29 12Q25 18 14 16Z',
            ][i]
          }
        />
        {i !== 1 && <path fill="#382e28" d="M11 21Q21 37 33 21Q32 35 22 34Q12 34 11 21" />}
        <path stroke="#262623" strokeWidth="2" d="M17 20v3M27 20v3" />
        <path fill="none" stroke="#fff" d="M19 26q3 3 6 0" />
        {i === 1 && (
          <g stroke="#232323" fill="none">
            <circle cx="17" cy="21" r="4" />
            <circle cx="27" cy="21" r="4" />
            <path d="M21 21h2" />
          </g>
        )}
      </g>
    </svg>
  )
}
export function Modal({ title, children, close }: any) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (st.error) ref.current?.querySelector('[role=alert]')?.scrollIntoView()
  }, [st.error])
  useEffect(() => {
    ref.current?.showModal()
    ref.current?.querySelector<HTMLInputElement>('input[aria-label=Amount]')?.focus()
  }, [])
  const start = useRef(0)
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div
        className="grab"
        aria-hidden
        onTouchStart={(e) => {
          start.current = e.touches[0].clientY
        }}
        onTouchEnd={(e) => {
          if (e.changedTouches[0].clientY - start.current > 50) close()
        }}
      />
      <div className="bar">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {st.error && (
        <p className="warn" role="alert">
          {st.error}
        </p>
      )}
      {children}
    </dialog>
  )
}
export function People({ d, set, names, field = 'people' }: any) {
  return (
    <div className="chips">
      {names.map((n: string, i: number) => (
        <button
          type="button"
          key={n}
          aria-pressed={d[field]?.includes(i) || false}
          onClick={() =>
            set(
              field,
              d[field]?.includes(i)
                ? d[field].filter((j: number) => i !== j)
                : [...(d[field] || []), i],
            )
          }
        >
          {d[field]?.includes(i) && <Check />}
          {n}
        </button>
      ))}
    </div>
  )
}
export const namesOf = (s: Row) => Object.fromEntries(ids.map((i) => [i, s.names[i]]))
export const opts = (xs: Row[]) => Object.fromEntries(xs.map((x) => [x.id, x.title]))
export function Fields({ d, set, fields }: any) {
  return (
    <div className="fields">
      {fields.map(([k, label, type = 'text', required = false]: any) => {
        const props = { value: d[k] ?? '', onChange: (e: any) => set(k, e.target.value), required }
        return (
          <label key={k}>
            {label}
            {typeof type === 'object' ? (
              <select {...props}>
                <option value="">Choose…</option>
                {Object.entries(
                  Array.isArray(type) ? Object.fromEntries(type.map((t) => [t, t])) : type,
                ).map(([key, name]: any) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
              </select>
            ) : type === 'check' ? (
              <input type="checkbox" checked={!!d[k]} onChange={(e) => set(k, e.target.checked)} />
            ) : type === 'file' ? (
              <input
                type="file"
                accept="image/png,image/jpeg,application/pdf"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (f) {
                    set(k, 'uploading')
                    try {
                      set(k, (await st.api('upload', f)).id)
                    } catch (e) {
                      set(k, '')
                      st.problem(e)
                    }
                  }
                }}
              />
            ) : type === 'area' ? (
              <textarea {...props} />
            ) : (
              <input
                {...props}
                type={type === 'money' ? 'text' : type}
                inputMode={type === 'money' ? 'decimal' : undefined}
                min={type === 'number' ? 0 : undefined}
              />
            )}
          </label>
        )
      })}
    </div>
  )
}
export function Form({ initial = {}, fields = [], children, submit, label = 'Save', change }: any) {
  const [d, update] = useState<Row>(initial),
    [saving, wait] = useState(false)
  function set(k: string, v: any) {
    update((prev) => ({ ...prev, [k]: v }))
    change?.({ ...d, [k]: v })
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        wait(true)
        try {
          await submit(d)
        } catch (e) {
          st.problem(e)
        } finally {
          wait(false)
        }
      }}
    >
      {fields.length > 7 ? (
        <>
          <Fields fields={fields.slice(0, 6)} {...{ d, set }} />
          <details open={!!initial.id}>
            <summary>More details</summary>
            <Fields fields={fields.slice(6)} {...{ d, set }} />
          </details>
        </>
      ) : (
        <Fields {...{ fields, d, set }} />
      )}
      {typeof children === 'function' ? children(d, set) : children}
      <footer>
        <button className="primary" disabled={saving || d.file === 'uploading'}>
          {saving
            ? 'Saving…'
            : d.file === 'uploading'
              ? 'Uploading…'
              : typeof label === 'function'
                ? label(d)
                : label}
        </button>
      </footer>
    </form>
  )
}
export function Directions({ x }: { x: Row }) {
  const dest = x.location || x.address || x.town
  return x.map || dest ? (
    <a
      href={
        /^https:\/\//.test(x.map) ? x.map : 'https://maps.google.com/?q=' + encodeURIComponent(dest)
      }
      target="_blank"
      rel="noreferrer"
    >
      <MapPin />
      Directions
    </a>
  ) : null
}
export function Call({ x }: { x?: Row }) {
  return x?.phone ? (
    <a href={'tel:' + phone(x.phone)}>
      <Phone />
      Call {x.title}
    </a>
  ) : null
}
export function Attachment({ id }: any) {
  return id ? (
    <button
      onClick={async () => {
        try {
          const x = await st.api('file', { id })
          if (embedded) {
            download(await (await fetch(x.url)).blob(), 'attachment')
            return
          }
          const a = document.createElement('a')
          a.href = x.url || x.data
          a.download = 'attachment'
          a.click()
        } catch (e) {
          st.problem(e)
        }
      }}
    >
      <Paperclip />
      Download private file
    </button>
  ) : null
}
export function Line({ children, onClick, icon }: any) {
  return (
    <button className="line" onClick={onClick}>
      {icon}
      <span>{children}</span>
      <ChevronRight />
    </button>
  )
}
export const act = (fn: () => Promise<any>) => () => fn().catch(st.problem)
