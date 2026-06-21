import { useState } from "react"
import { apiClient } from "@/api/axios"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"

interface EditUserDialogProps {
  isOpen: boolean
  email: string
  currentRole: string
  onClose: () => void
  onSuccess: (email: string, newRole: string) => void
}

export function EditUserDialog({
  isOpen,
  email,
  currentRole,
  onClose,
  onSuccess,
}: EditUserDialogProps) {
  const [selectedRole, setSelectedRole] = useState(currentRole)
  const [isLoading, setIsLoading] = useState(false)

  const handleSave = async () => {
    if (selectedRole === currentRole) {
      onClose()
      return
    }

    try {
      setIsLoading(true)
      await apiClient.put(`/api/users/${email}`, {
        email: email,
        role: selectedRole,
      })
      toast.success(`User role updated to ${selectedRole}`)
      onSuccess(email, selectedRole)
      onClose()
    } catch (error: any) {
      const errorMessage = error.response?.data?.detail || "Failed to update user role"
      toast.error(errorMessage)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit User Role</DialogTitle>
          <DialogDescription>Change the role for {email}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">New Role</label>
            <Select value={selectedRole} onValueChange={setSelectedRole}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="viewer">Viewer</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={isLoading}>
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              "Save Changes"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

