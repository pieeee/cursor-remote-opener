import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AddConnection, UpdateConnection } from '../../wailsjs/go/main/App';
import { main } from '../../wailsjs/go/models';

interface ConnectionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  connection?: main.Connection | null;
}

export function ConnectionDialog({
  isOpen,
  onClose,
  onSuccess,
  connection,
}: ConnectionDialogProps) {
  const [formData, setFormData] = useState<main.ConnectionForm>({
    name: '',
    host: '',
    username: '',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const isEditing = !!connection;

  useEffect(() => {
    if (connection) {
      setFormData({
        name: connection.name,
        host: connection.host,
        username: connection.username,
        password: connection.password || '',
      });
    } else {
      setFormData({
        name: '',
        host: '',
        username: '',
        password: '',
      });
    }
    setErrors({});
  }, [connection, isOpen]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.name.trim()) {
      newErrors.name = 'Connection name is required';
    }

    if (!formData.host.trim()) {
      newErrors.host = 'Host is required';
    }

    if (!formData.username.trim()) {
      newErrors.username = 'Username is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    setLoading(true);
    try {
      if (isEditing && connection) {
        await UpdateConnection(connection.id, formData);
      } else {
        await AddConnection(formData);
      }
      onSuccess();
    } catch (error) {
      console.error('Failed to save connection:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to save connection. Please try again.';
      setErrors({ submit: errorMessage });
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field: keyof main.ConnectionForm, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Connection' : 'Add New Connection'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update the connection details below.'
              : 'Enter the SSH connection details below.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="name">Connection Name</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder="e.g., Production Server"
                className={errors.name ? 'border-red-500' : ''}
              />
              {errors.name && (
                <p className="text-sm text-red-500">{errors.name}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="host">Host</Label>
              <Input
                id="host"
                value={formData.host}
                onChange={(e) => handleChange('host', e.target.value)}
                placeholder="e.g., 192.168.1.100 or example.com"
                className={errors.host ? 'border-red-500' : ''}
              />
              {errors.host && (
                <p className="text-sm text-red-500">{errors.host}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                value={formData.username}
                onChange={(e) => handleChange('username', e.target.value)}
                placeholder="e.g., root or ubuntu"
                className={errors.username ? 'border-red-500' : ''}
              />
              {errors.username && (
                <p className="text-sm text-red-500">{errors.username}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password (Optional)</Label>
              <Input
                id="password"
                type="password"
                value={formData.password}
                onChange={(e) => handleChange('password', e.target.value)}
                placeholder="Leave empty if using key authentication"
              />
              <p className="text-xs text-muted-foreground">
                Note: Passwords are stored locally on your device
              </p>
            </div>
          </div>
          {errors.submit && (
            <p className="text-sm text-red-500 mb-4">{errors.submit}</p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? 'Saving...' : isEditing ? 'Update' : 'Add'} Connection
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}