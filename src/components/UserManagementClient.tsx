'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);

export interface UserRow {
  id: string;
  name: string;
  email: string;
  status: 'unverified' | 'active' | 'blocked';
  lastLoginAt: string | null;
  createdAt: string;
}

interface CurrentUser {
  id: string;
  name: string;
  email: string;
  status: 'unverified' | 'active' | 'blocked';
}

type SortField = 'lastLoginAt' | 'name' | 'email' | 'status';
type SortDir = 'asc' | 'desc';

interface UserManagementClientProps {
  initialUser: CurrentUser;
  initialUsers: UserRow[];
}

/**
 * Formats a timestamp into a human-friendly relative string (e.g. "5 minutes ago").
 *
 * Important: Returns "Never" when a user has not signed in yet.
 * Note: Uses dayjs relativeTime plugin so no custom date-diff math is invented.
 * Nota bene: Exact timestamp is exposed separately via tooltip.
 */
function formatRelativeTime(isoDate: string | null): string {
  if (!isoDate) {
    return 'Never';
  }
  const diffSeconds = dayjs().diff(dayjs(isoDate), 'second');
  if (diffSeconds < 60) {
    return 'less than a minute ago';
  }
  return dayjs(isoDate).fromNow();
}

/**
 * Formats a timestamp into an exact date/time string for tooltip display.
 *
 * Important: Gives administrators exact audit visibility on hover.
 * Note: Returns "No login recorded" when `isoDate` is null.
 * Nota bene: Uses standard 24-hour formatting via dayjs.
 */
function formatExactTime(isoDate: string | null): string {
  if (!isoDate) {
    return 'No login recorded';
  }
  return dayjs(isoDate).format('MMMM D, YYYY HH:mm:ss');
}

/**
 * Maps internal user status enum to user-facing display label.
 *
 * Important: Keeps status presentation consistent across the table and navbar.
 * Note: Capitalizes the first letter of unverified, active, and blocked.
 * Nota bene: Avoids scattered inline string formatting.
 */
function formatStatusLabel(status: UserRow['status']): string {
  if (status === 'active') return 'Active';
  if (status === 'blocked') return 'Blocked';
  return 'Unverified';
}

/**
 * Interactive User Management Dashboard client component.
 *
 * Important: Implements the toolbar (Block, Unblock, Delete, Delete unverified, Filter),
 * multi-selection checkboxes without labels, sortable table columns, tooltips, and
 * Bootstrap status banners without animations or row-level action buttons.
 * Note: Automatically redirects to `/login` whenever the server reports that the current
 * user has been blocked or deleted.
 * Nota bene: Never uses browser alerts (`alert`, `confirm`, `prompt`).
 */
export function UserManagementClient({
  initialUser,
  initialUsers,
}: UserManagementClientProps) {
  const router = useRouter();

  const [currentUser] = useState<CurrentUser>(initialUser);
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortField>('lastLoginAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [filterText, setFilterText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'danger' | 'info';
    text: string;
  } | null>(null);

  const selectAllRef = useRef<HTMLInputElement | null>(null);

  const visibleUserIds = useMemo(() => users.map((u) => u.id), [users]);
  const allSelected =
    visibleUserIds.length > 0 && visibleUserIds.every((id) => selectedIds.includes(id));
  const someSelected =
    visibleUserIds.some((id) => selectedIds.includes(id)) && !allSelected;
  const unverifiedCount = useMemo(
    () => users.filter((u) => u.status === 'unverified').length,
    [users]
  );

  // Important: Keep the header checkbox indeterminate state synchronized with partial selections.
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  /**
   * Fetches the sorted and filtered user list from GET /api/users.
   *
   * Important: Redirects immediately to `/login` if the server returns 401 (blocked/deleted).
   * Note: Preserves selection only for users still present in the refreshed list.
   * Nota bene: Always reflects live database state.
   */
  const fetchUsers = useCallback(
    async (nextSortBy: SortField, nextSortDir: SortDir, nextFilter: string) => {
      setIsLoading(true);
      try {
        const params = new URLSearchParams({
          sortBy: nextSortBy,
          sortDir: nextSortDir,
          filter: nextFilter,
        });
        const response = await fetch(`/api/users?${params.toString()}`, {
          cache: 'no-store',
        });
        const data = await response.json();

        if (response.status === 401 || data?.redirect) {
          const reasonQuery = data?.reason ? `?reason=${encodeURIComponent(data.reason)}` : '';
          router.replace(`/login${reasonQuery}`);
          return;
        }

        if (!response.ok) {
          setStatusBanner({
            type: 'danger',
            text: data.error || 'Failed to load users.',
          });
          return;
        }

        const fetchedUsers: UserRow[] = data.users || [];
        setUsers(fetchedUsers);
        const validIdSet = new Set(fetchedUsers.map((u) => u.id));
        setSelectedIds((prev) => prev.filter((id) => validIdSet.has(id)));
      } catch {
        setStatusBanner({
          type: 'danger',
          text: 'Network error while refreshing user list.',
        });
      } finally {
        setIsLoading(false);
      }
    },
    [router]
  );

  /**
   * Toggles sorting when a table column header is clicked.
   *
   * Important: Clicking the active column flips direction; clicking a new column sets asc/desc.
   * Note: Triggers a fresh server-sorted query via `fetchUsers`.
   * Nota bene: Last seen defaults to descending order.
   */
  function handleSort(field: SortField) {
    const nextDir: SortDir =
      sortBy === field ? (sortDir === 'asc' ? 'desc' : 'asc') : field === 'lastLoginAt' ? 'desc' : 'asc';
    setSortBy(field);
    setSortDir(nextDir);
    void fetchUsers(field, nextDir, filterText);
  }

  /**
   * Handles filter input changes and queries the server.
   *
   * Important: Filters by name or e-mail in PostgreSQL.
   * Note: Keeps toolbar layout stable while updating table rows.
   * Nota bene: Clears stale banners only when explicit actions occur.
   */
  function handleFilterChange(event: React.ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;
    setFilterText(value);
    void fetchUsers(sortBy, sortDir, value);
  }

  /**
   * Toggles selection of all visible users from the header checkbox.
   *
   * Important: Implements THE FOURTH REQUIREMENT (select all / deselect all checkbox).
   * Note: When all visible rows are selected, clicking clears selection; otherwise selects all.
   * Nota bene: Never uses labels inside the checkbox column.
   */
  function handleToggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleUserIds);
    }
  }

  /**
   * Toggles selection for a single user row checkbox.
   *
   * Important: Supports arbitrary multi-selection including the current user.
   * Note: Preserves order-independent ID array state.
   * Nota bene: Row checkboxes contain no labels.
   */
  function handleToggleRow(userId: string) {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  /**
   * Executes a toolbar action (`block`, `unblock`, `delete`, `delete_unverified`).
   *
   * Important: If the current user is blocked or deleted by the action, redirects immediately
   * to `/login` with the corresponding reason.
   * Note: Refreshes the user table after every non-self-terminating action.
   * Nota bene: All feedback is shown in the Bootstrap alert banner, never via browser alerts.
   */
  async function handleToolbarAction(
    action: 'block' | 'unblock' | 'delete' | 'delete_unverified'
  ) {
    setIsSubmitting(true);
    setStatusBanner(null);

    try {
      const response = await fetch('/api/users/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          userIds: action === 'delete_unverified' ? [] : selectedIds,
        }),
      });

      const data = await response.json();

      if (response.status === 401 || data?.redirect) {
        const reasonQuery = data?.reason ? `?reason=${encodeURIComponent(data.reason)}` : '';
        router.replace(`/login${reasonQuery}`);
        return;
      }

      if (!response.ok) {
        setStatusBanner({
          type: 'danger',
          text: data.error || 'Action failed.',
        });
        return;
      }

      setStatusBanner({
        type: 'success',
        text: data.message || 'Operation completed successfully.',
      });
      setSelectedIds([]);
      await fetchUsers(sortBy, sortDir, filterText);
    } catch {
      setStatusBanner({
        type: 'danger',
        text: 'Network error while executing action.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  /**
   * Signs the current user out and redirects to `/login`.
   *
   * Important: Calls POST /api/auth/logout to clear the HTTP-only session cookie.
   * Note: Refreshes Next.js router state so protected pages cannot be rendered from cache.
   * Nota bene: Available in the top navigation bar at all times.
   */
  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  }

  /**
   * Renders a directional sort indicator icon for sortable table headers.
   *
   * Important: Clearly communicates active sort column and direction to the user.
   * Note: Inactive columns show a muted bi-arrow-down-up hint.
   * Nota bene: Keeps header layout compact and aligned.
   */
  function renderSortIcon(field: SortField) {
    if (sortBy !== field) {
      return <i className="bi bi-arrow-down-up text-muted ms-1 small" />;
    }
    return sortDir === 'asc' ? (
      <i className="bi bi-arrow-up text-primary ms-1 small" />
    ) : (
      <i className="bi bi-arrow-down text-primary ms-1 small" />
    );
  }

  return (
    <div className="min-vh-100 bg-light">
      <nav className="navbar navbar-expand-md navbar-light bg-white border-bottom">
        <div className="container-xl">
          <span className="navbar-brand app-brand mb-0 h1">THE APP</span>

          <div className="d-flex align-items-center gap-3 ms-auto">
            <div className="text-end d-none d-sm-block">
              <div className="small fw-semibold">{currentUser.name}</div>
              <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                {currentUser.email} &middot; {formatStatusLabel(currentUser.status)}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm"
              onClick={handleLogout}
              title="Sign out"
            >
              <i className="bi bi-box-arrow-right me-1" />
              Logout
            </button>
          </div>
        </div>
      </nav>

      <main className="container-xl py-4">
        {statusBanner && (
          <div
            className={`alert alert-${statusBanner.type} alert-dismissible py-2 px-3 small mb-3`}
            role="alert"
          >
            <i
              className={`bi ${
                statusBanner.type === 'success'
                  ? 'bi-check-circle-fill'
                  : 'bi-exclamation-triangle-fill'
              } me-2`}
            />
            {statusBanner.text}
            <button
              type="button"
              className="btn-close btn-sm"
              aria-label="Close"
              onClick={() => setStatusBanner(null)}
            />
          </div>
        )}

        <div className="card shadow-sm border bg-white">
          <div className="card-header bg-light border-bottom py-2 px-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
              <div className="d-flex flex-wrap align-items-center gap-2" role="toolbar" aria-label="User actions toolbar">
                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm bg-white"
                  disabled={selectedIds.length === 0 || isSubmitting}
                  onClick={() => handleToolbarAction('block')}
                  title="Block selected users"
                >
                  <i className="bi bi-lock-fill me-1" />
                  Block
                </button>

                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm bg-white"
                  disabled={selectedIds.length === 0 || isSubmitting}
                  onClick={() => handleToolbarAction('unblock')}
                  title="Unblock"
                  aria-label="Unblock"
                >
                  <i className="bi bi-unlock-fill" />
                </button>

                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm bg-white"
                  disabled={selectedIds.length === 0 || isSubmitting}
                  onClick={() => handleToolbarAction('delete')}
                  title="Delete"
                  aria-label="Delete"
                >
                  <i className="bi bi-trash-fill" />
                </button>

                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm bg-white"
                  disabled={unverifiedCount === 0 || isSubmitting}
                  onClick={() => handleToolbarAction('delete_unverified')}
                  title="Delete unverified"
                  aria-label="Delete unverified"
                >
                  <i className="bi bi-person-x-fill" />
                </button>
              </div>

              <div className="ms-auto" style={{ minWidth: '200px', maxWidth: '260px', width: '100%' }}>
                <input
                  type="search"
                  className="form-control form-control-sm"
                  placeholder="Filter"
                  aria-label="Filter users"
                  value={filterText}
                  onChange={handleFilterChange}
                />
              </div>
            </div>
          </div>

          <div className="table-responsive">
            <table className="table table-hover mb-0">
              <thead className="table-light">
                <tr>
                  <th scope="col" className="text-center" style={{ width: '44px' }}>
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      className="form-check-input"
                      checked={allSelected}
                      onChange={handleToggleSelectAll}
                      aria-label="Select all users"
                    />
                  </th>
                  <th
                    scope="col"
                    className="sortable-header"
                    onClick={() => handleSort('name')}
                  >
                    Name {renderSortIcon('name')}
                  </th>
                  <th
                    scope="col"
                    className="sortable-header"
                    onClick={() => handleSort('email')}
                  >
                    Email {renderSortIcon('email')}
                  </th>
                  <th
                    scope="col"
                    className="sortable-header"
                    onClick={() => handleSort('status')}
                  >
                    Status {renderSortIcon('status')}
                  </th>
                  <th
                    scope="col"
                    className="sortable-header"
                    onClick={() => handleSort('lastLoginAt')}
                  >
                    Last seen {renderSortIcon('lastLoginAt')}
                  </th>
                </tr>
              </thead>

              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center text-muted py-4">
                      {isLoading ? 'Loading users...' : 'No users found.'}
                    </td>
                  </tr>
                ) : (
                  users.map((user) => {
                    const isChecked = selectedIds.includes(user.id);
                    const isBlocked = user.status === 'blocked';
                    return (
                      <tr key={user.id} className={isChecked ? 'table-active' : undefined}>
                        <td className="text-center">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={isChecked}
                            onChange={() => handleToggleRow(user.id)}
                            aria-label={`Select ${user.name}`}
                          />
                        </td>
                        <td>
                          <span
                            className={
                              isBlocked
                                ? 'text-decoration-line-through text-muted'
                                : 'fw-medium'
                            }
                          >
                            {user.name}
                          </span>
                        </td>
                        <td className={isBlocked ? 'text-muted' : undefined}>{user.email}</td>
                        <td>
                          <span
                            className={
                              user.status === 'blocked'
                                ? 'text-danger fw-medium'
                                : user.status === 'active'
                                  ? 'text-success fw-medium'
                                  : 'text-warning-emphasis fw-medium'
                            }
                          >
                            {formatStatusLabel(user.status)}
                          </span>
                        </td>
                        <td>
                          <span
                            title={formatExactTime(user.lastLoginAt)}
                            className="text-muted"
                            style={{ cursor: 'help' }}
                          >
                            {formatRelativeTime(user.lastLoginAt)}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
