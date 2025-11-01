import { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, Server } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConnectionDialog } from './ConnectionDialog';
import { GetConnections, DeleteConnection } from '../../wailsjs/go/main/App';
import { main } from '../../wailsjs/go/models';

interface ConnectionListProps {
  onConnect?: (connection: main.Connection) => void;
}

export function ConnectionList({ onConnect }: ConnectionListProps) {
  const [connections, setConnections] = useState<main.Connection[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingConnection, setEditingConnection] = useState<main.Connection | null>(null);
  const [loading, setLoading] = useState(true);

  const loadConnections = async () => {
    try {
      const conns = await GetConnections();
      setConnections(conns || []);
    } catch (error) {
      console.error('Failed to load connections:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConnections();
  }, []);

  const handleAddConnection = () => {
    setEditingConnection(null);
    setIsDialogOpen(true);
  };

  const handleEditConnection = (connection: main.Connection) => {
    setEditingConnection(connection);
    setIsDialogOpen(true);
  };

  const handleDeleteConnection = async (id: string) => {
    if (confirm('Are you sure you want to delete this connection?')) {
      try {
        await DeleteConnection(id);
        await loadConnections();
      } catch (error) {
        console.error('Failed to delete connection:', error);
      }
    }
  };

  const handleDialogSuccess = async () => {
    setIsDialogOpen(false);
    setEditingConnection(null);
    await loadConnections();
  };

  const handleConnectClick = (connection: main.Connection) => {
    onConnect?.(connection);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted-foreground">Loading connections...</div>
      </div>
    );
  }

  if (connections.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <Server className="h-16 w-16 text-muted-foreground" />
        <div className="text-center space-y-2">
          <h3 className="text-lg font-medium">No connections found</h3>
          <p className="text-muted-foreground max-w-md">
            Get started by adding your first SSH connection. You can store host details,
            credentials, and easily manage multiple remote servers.
          </p>
        </div>
        <Button onClick={handleAddConnection} className="mt-4">
          <Plus className="mr-2 h-4 w-4" />
          Add Connection
        </Button>
        <ConnectionDialog
          isOpen={isDialogOpen}
          onClose={() => setIsDialogOpen(false)}
          onSuccess={handleDialogSuccess}
          connection={editingConnection}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">SSH Connections</h1>
          <p className="text-muted-foreground">
            Manage your remote server connections
          </p>
        </div>
        <Button onClick={handleAddConnection}>
          <Plus className="mr-2 h-4 w-4" />
          Add Connection
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {connections.map((connection) => (
          <Card key={connection.id} className="hover:shadow-md transition-shadow cursor-pointer">
            <CardHeader 
              className="pb-3"
              onClick={() => handleConnectClick(connection)}
            >
              <CardTitle className="flex items-center gap-2 text-lg">
                <Server className="h-5 w-5" />
                {connection.name}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div 
                className="space-y-3"
                onClick={() => handleConnectClick(connection)}
              >
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground">Host</div>
                  <div className="font-mono text-sm">{connection.host}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground">Username</div>
                  <div className="font-mono text-sm">{connection.username}</div>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button
                  variant="default"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleConnectClick(connection);
                  }}
                  className="flex-1"
                >
                  Connect
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleEditConnection(connection);
                  }}
                >
                  <Edit className="h-3 w-3" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteConnection(connection.id);
                  }}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <ConnectionDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onSuccess={handleDialogSuccess}
        connection={editingConnection}
      />
    </div>
  );
}