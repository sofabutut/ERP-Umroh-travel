"use client"

import * as React from "react"
import { downloadXlsx } from "@/lib/xlsx"
import {
  type ColumnDef,
  type SortingState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table"
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search } from "lucide-react"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    align?: "right" | "center"
    /** nilai teks untuk ekspor */
    exportValue?: (row: TData) => string | number
    className?: string
  }
}

export function DataTable<T>({
  data,
  columns,
  searchPlaceholder = "Cari…",
  toolbar,
  onRowClick,
  pageSize = 15,
  exportName,
  footer,
  emptyText = "Tidak ada data",
  dense,
  rowClassName,
}: {
  data: T[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: ColumnDef<T, any>[]
  searchPlaceholder?: string
  toolbar?: React.ReactNode
  onRowClick?: (row: T) => void
  pageSize?: number
  exportName?: string
  footer?: React.ReactNode
  emptyText?: string
  dense?: boolean
  rowClassName?: (row: T) => string | undefined
}) {
  const [sorting, setSorting] = React.useState<SortingState>([])
  const [globalFilter, setGlobalFilter] = React.useState("")
  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
    globalFilterFn: (row, _id, value) => {
      const q = String(value).toLowerCase()
      return JSON.stringify(row.original).toLowerCase().includes(q)
    },
  })

  function exportCsv() {
    const cols = table.getAllLeafColumns().filter((c) => c.columnDef.meta?.exportValue)
    const head = cols.map((c) => (typeof c.columnDef.header === "string" ? c.columnDef.header : c.id))
    const rows = table.getFilteredRowModel().rows.map((r) => cols.map((c) => c.columnDef.meta!.exportValue!(r.original)))
    downloadXlsx(exportName!, [{ name: exportName!, rows: [head, ...rows], boldRows: [0], freezeRows: 1 }])
  }

  const pageCount = table.getPageCount()
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={globalFilter} onChange={(e) => setGlobalFilter(e.target.value)} placeholder={searchPlaceholder} className="pl-8" aria-label="Cari di tabel" />
        </div>
        {toolbar}
        {exportName && (
          <Button variant="outline" size="sm" className="ml-auto" onClick={exportCsv}>
            <Download /> Ekspor Excel
          </Button>
        )}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id} className="hover:bg-transparent">
                {hg.headers.map((h) => {
                  const meta = h.column.columnDef.meta
                  const sorted = h.column.getIsSorted()
                  return (
                    <TableHead key={h.id} className={cn("h-9 bg-muted/50 text-xs", meta?.align === "right" && "text-right", meta?.align === "center" && "text-center", meta?.className)}>
                      {h.isPlaceholder ? null : h.column.getCanSort() ? (
                        <button type="button" onClick={h.column.getToggleSortingHandler()} className={cn("inline-flex items-center gap-1 hover:text-foreground", meta?.align === "right" && "flex-row-reverse")}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {sorted === "asc" ? <ArrowUp className="size-3" /> : sorted === "desc" ? <ArrowDown className="size-3" /> : null}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  onKeyDown={onRowClick ? (e) => e.key === "Enter" && onRowClick(row.original) : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  className={cn(onRowClick && "cursor-pointer focus-visible:bg-muted focus-visible:outline-none", rowClassName?.(row.original))}
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta
                    return (
                      <TableCell key={cell.id} className={cn(dense ? "py-1.5" : "py-2.5", meta?.align === "right" && "num text-right", meta?.align === "center" && "text-center", meta?.className)}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  {emptyText}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
          {footer && <TableFooter>{footer}</TableFooter>}
        </Table>
      </div>
      {pageCount > 1 && (
        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>
            {table.getFilteredRowModel().rows.length} baris · halaman {table.getState().pagination.pageIndex + 1} dari {pageCount}
          </span>
          <div className="flex gap-1">
            <Button variant="outline" size="icon-sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Halaman sebelumnya">
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon-sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Halaman berikutnya">
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
