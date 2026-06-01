import Link from "next/link";
import { getConversionPageHref } from "./conversionListModel";

interface ConversionPaginationProps {
  page: number;
  totalPages: number;
}

export function ConversionPagination({ page, totalPages }: ConversionPaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label="分页"
      style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 24 }}
    >
      {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
        <Link
          key={pageNumber}
          href={getConversionPageHref(pageNumber)}
          className="btn at-btn"
          style={{
            padding: "4px 10px",
            fontSize: 12,
            background: pageNumber === page ? "var(--terra)" : undefined,
            color: pageNumber === page ? "white" : undefined,
          }}
        >
          {pageNumber}
        </Link>
      ))}
    </nav>
  );
}
