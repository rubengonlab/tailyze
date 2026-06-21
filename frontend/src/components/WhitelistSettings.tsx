import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useAuth } from "@/context/AuthContext"
import { apiClient } from "@/api/axios"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { EditUserDialog } from "./EditUserDialog"
import { AddUserDialog } from "./AddUserDialog"
import { MoreHorizontal, Trash2, Edit, Plus } from "lucide-react"

interface WhitelistUser {
  id: number
  email: string
  role: string
  created_at: string
}

export function WhitelistSettings() {
  const { t } = useTranslation()
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState<WhitelistUser[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDeleting, setIsDeleting] = useState<string | null>(null)
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(null)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<WhitelistUser | null>(null)

  const isOwner = currentUser?.role === "owner"

  // Fetch users from API
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        setIsLoading(true)
        const response = await apiClient.get<WhitelistUser[]>("/api/users")
        setUsers(Array.isArray(response.data) ? response.data : [])
      } catch (error) {
        toast.error("Failed to load whitelist users")
      } finally {
        setIsLoading(false)
      }
    }

    fetchUsers()
  }, [])

  // Format date to DD/MM/YYYY
  const formatDate = (dateString: string): string => {
    const date = new Date(dateString)
    const day = String(date.getDate()).padStart(2, "0")
    const month = String(date.getMonth() + 1).padStart(2, "0")
    const year = date.getFullYear()
    return `${day}/${month}/${year}`
  }

  // Handle delete user (called after confirmation)
  const handleDeleteUser = async () => {
    if (!isOwner || !confirmDeleteEmail) return
    const email = confirmDeleteEmail
    try {
      setIsDeleting(email)
      setConfirmDeleteEmail(null)
      await apiClient.delete(`/api/users/${email}`)
      setUsers((prev) => prev.filter((u) => u.email !== email))
      toast.success(`${email} ${t("whitelistSettings.removedFromWhitelist")}`)
    } catch (error: any) {
      const errorMessage = error.response?.data?.detail || t("whitelistSettings.errorDeleteFailed")
      toast.error(errorMessage)
    } finally {
      setIsDeleting(null)
    }
  }

  // Handle add user
  const handleAddUser = () => {
    setAddDialogOpen(true)
  }

  // Handle successful add
  const handleAddSuccess = (newUser: WhitelistUser) => {
    setUsers((prev) => [...prev, newUser])
  }

  // Handle edit user
  const handleEditUser = (user: WhitelistUser) => {
    setEditingUser(user)
    setEditDialogOpen(true)
  }

  // Handle successful edit
  const handleEditSuccess = (email: string, newRole: string) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.email === email ? { ...u, role: newRole } : u
      )
    )
  }

  // Skeleton loader for table
  if (isLoading) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{t('whitelistSettings.title')}</h2>
            <p className="text-sm text-muted-foreground mt-2">
              {t('whitelistSettings.description')}
            </p>
          </div>
          <Skeleton className="h-10 w-32" />
        </div>

        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>{t('whitelistSettings.action')}</TableHead>
                <TableHead>Created</TableHead>
                {isOwner && <TableHead>{t('whitelistSettings.action')}</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <Skeleton className="h-4 w-48" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-20" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-24" />
                  </TableCell>
                  {isOwner && (
                    <TableCell>
                      <Skeleton className="h-8 w-10" />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    )
  }

  // Main content
  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t('whitelistSettings.title')}</h2>
          <p className="text-sm text-muted-foreground mt-2">
            {t('whitelistSettings.description')}
          </p>
        </div>
        {isOwner && (
          <Button onClick={handleAddUser} className="flex items-center gap-2">
            <Plus className="h-4 w-4" />
            {t('whitelistSettings.addDevice')}
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="border rounded-lg overflow-hidden bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead>Email</TableHead>
              <TableHead>{t('whitelistSettings.action')}</TableHead>
              <TableHead>Created</TableHead>
              {isOwner && <TableHead className="text-right">{t('whitelistSettings.action')}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={isOwner ? 4 : 3}
                  className="text-center py-8 text-muted-foreground"
                >
                  {t('whitelistSettings.noDevices')}
                </TableCell>
              </TableRow>
            ) : (
              users.map((u) => {
                const isCurrentUser = u.email === currentUser?.email
                const isOwnerUser = u.role === "owner"

                return (
                  <TableRow key={u.email} className="hover:bg-muted/50">
                    <TableCell className="font-medium">{u.email}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-200">
                        {u.role}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDate(u.created_at)}
                    </TableCell>
                    {isOwner && (
                      <TableCell className="text-right">
                        {/* Hide actions for current user or owner */}
                        {!isCurrentUser && !isOwnerUser ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={isDeleting === u.email}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem onClick={() => handleEditUser(u)}>
                                <Edit className="h-4 w-4 mr-2" />
                                {t('whitelistSettings.edit')}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => setConfirmDeleteEmail(u.email)}
                                className="text-red-600 focus:text-red-600"
                                disabled={isDeleting === u.email}
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                {t('whitelistSettings.delete')}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Edit User Dialog */}
      {editingUser && (
        <EditUserDialog
          isOpen={editDialogOpen}
          email={editingUser.email}
          currentRole={editingUser.role}
          onClose={() => {
            setEditDialogOpen(false)
            setEditingUser(null)
          }}
          onSuccess={handleEditSuccess}
        />
      )}

      {/* Add User Dialog */}
      <AddUserDialog
        isOpen={addDialogOpen}
        onClose={() => setAddDialogOpen(false)}
        onSuccess={handleAddSuccess}
      />

      {/* Confirm Delete Dialog */}
      <Dialog
        open={!!confirmDeleteEmail}
        onOpenChange={(open) => { if (!open) setConfirmDeleteEmail(null) }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("whitelistSettings.confirmDeleteTitle")}</DialogTitle>
            <DialogDescription>
              {t("whitelistSettings.confirmDeleteDescription", { email: confirmDeleteEmail })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setConfirmDeleteEmail(null)}
              disabled={!!isDeleting}
            >
              {t("whitelistSettings.cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteUser}
              disabled={!!isDeleting}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              {t("whitelistSettings.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}



