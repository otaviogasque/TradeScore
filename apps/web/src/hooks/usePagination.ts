import { useState, useMemo } from 'react';

export function usePagination<T>(items: T[], defaultPageSize = 25) {
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(defaultPageSize);

    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));

    const currentItems = useMemo(
        () => items.slice((page - 1) * pageSize, page * pageSize),
        [items, page, pageSize],
    );

    const goToPage = (p: number) => setPage(Math.min(Math.max(1, p), totalPages));
    const nextPage = () => goToPage(page + 1);
    const prevPage = () => goToPage(page - 1);
    const changePageSize = (size: number) => { setPageSize(size); setPage(1); };

    return { page, pageSize, totalPages, currentItems, goToPage, nextPage, prevPage, changePageSize };
}
