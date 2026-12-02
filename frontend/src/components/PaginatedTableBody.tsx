import React, { Children, useEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginatedTableBodyProps {
  children: ReactNode;
  columnCount: number;
  resetKey?: string | number;
  pageSize?: number;
}

export const PaginatedTableBody: React.FC<PaginatedTableBodyProps> = ({
  children,
  columnCount,
  resetKey,
  pageSize = 4,
}) => {
  const rows = Children.toArray(children);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const [page, setPage] = useState(0);
  const currentPage = Math.min(page, pageCount - 1);
  const firstItem = currentPage * pageSize;
  const visibleRows = rows.slice(firstItem, firstItem + pageSize);

  useEffect(() => {
    setPage(0);
  }, [resetKey]);

  useEffect(() => {
    if (page !== currentPage) setPage(currentPage);
  }, [page, currentPage]);

  return (
    <>
      <tbody className="divide-y divide-[#e9e2d4] dark:divide-white/10">
        {visibleRows.length > 0 ? visibleRows : (
          <tr>
            <td colSpan={columnCount} className="px-4 py-5 text-center text-xs text-[#706052] dark:text-[#ada393]">
              Aucun résultat à afficher.
            </td>
          </tr>
        )}
      </tbody>
      {rows.length > pageSize && (
        <tfoot>
          <tr className="border-t border-[#e9e2d4] dark:border-white/10">
            <td colSpan={columnCount} className="px-4 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#706052] dark:text-[#ada393]">
                  Affichage {firstItem + 1}–{Math.min(firstItem + pageSize, rows.length)} sur {rows.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentPage === 0}
                    onClick={() => setPage((value) => Math.max(0, value - 1))}
                    className="inline-flex items-center gap-1 rounded-md border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1.5 font-semibold text-[#c2400c] dark:text-[#ef6c22] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Précédent
                  </button>
                  <span className="font-mono tabular-nums">{currentPage + 1} / {pageCount}</span>
                  <button
                    type="button"
                    disabled={currentPage >= pageCount - 1}
                    onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}
                    className="inline-flex items-center gap-1 rounded-md border border-[#e9e2d4] dark:border-white/15 px-2.5 py-1.5 font-semibold text-[#c2400c] dark:text-[#ef6c22] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Suivant <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </td>
          </tr>
        </tfoot>
      )}
    </>
  );
};
