import { useState, useEffect, useCallback, useMemo } from 'react';
import { ArrowLeft, Folder, File, Home, ChevronRight, Loader2, Eye, EyeOff, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ConnectSSH, ListFiles, ChangeDirectory, DisconnectSSH, OpenInCursor } from '../../wailsjs/go/main/App';
import { main } from '../../wailsjs/go/models';

interface FileExplorerProps {
  connection: main.Connection;
  onBack: () => void;
}

export function FileExplorer({ connection, onBack }: FileExplorerProps) {
  const [files, setFiles] = useState<main.FileInfo[]>([]);
  const [currentPath, setCurrentPath] = useState('');
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);

  const loadFiles = useCallback(async (path: string) => {
    setLoading(true);
    setError(null);
    try {
      const fileList = await ListFiles(connection.id, path);
      setFiles(fileList || []);
    } catch (error) {
      setError(`Failed to list files: ${error}`);
    } finally {
      setLoading(false);
    }
  }, [connection.id]);

  const connectToServer = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      const result = await ConnectSSH(connection.id);
      if (result.success) {
        setCurrentPath(result.currentPath);
        await loadFiles(result.currentPath);
      } else {
        setError(result.message);
      }
    } catch (error) {
      setError(`Failed to connect: ${error}`);
    } finally {
      setConnecting(false);
    }
  }, [connection.id, loadFiles]);

  useEffect(() => {
    connectToServer();
    return () => {
      // Cleanup: disconnect when component unmounts
      DisconnectSSH(connection.id).catch(console.error);
    };
  }, [connection.id, connectToServer]);

  const handleFolderClick = async (folderPath: string) => {
    try {
      const newPath = await ChangeDirectory(connection.id, folderPath);
      setCurrentPath(newPath);
      await loadFiles(newPath);
    } catch (error) {
      setError(`Failed to navigate: ${error}`);
    }
  };

  const handleHomeClick = async () => {
    try {
      const newPath = await ChangeDirectory(connection.id, '~');
      setCurrentPath(newPath);
      await loadFiles(newPath);
    } catch (error) {
      setError(`Failed to navigate home: ${error}`);
    }
  };

  const handleParentClick = async () => {
    const parentPath = currentPath === '/' ? '/' : currentPath.split('/').slice(0, -1).join('/') || '/';
    await handleFolderClick(parentPath);
  };

  const handleOpenInCursor = async (path: string) => {
    try {
      await OpenInCursor(connection.id, path);
    } catch (error) {
      setError(`Failed to open in Cursor: ${error}`);
    }
  };

  const getBreadcrumbs = () => {
    if (!currentPath || currentPath === '/') return [{ name: 'root', path: '/' }];
    
    const parts = currentPath.split('/').filter(part => part !== '');
    const breadcrumbs = [{ name: 'root', path: '/' }];
    
    let currentBreadcrumbPath = '';
    for (const part of parts) {
      currentBreadcrumbPath += '/' + part;
      breadcrumbs.push({ name: part, path: currentBreadcrumbPath });
    }
    
    return breadcrumbs;
  };

  // Filter files based on showHidden state
  const filteredFiles = useMemo(() => {
    if (showHidden) {
      return files;
    }
    return files.filter(file => !file.name.startsWith('.'));
  }, [files, showHidden]);

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  if (connecting) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin mx-auto" />
          <div>Connecting to {connection.name}...</div>
        </div>
      </div>
    );
  }

  if (error && connecting) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
          <h1 className="text-2xl font-bold">{connection.name}</h1>
        </div>
        <Card>
          <CardContent className="pt-6">
            <div className="text-center space-y-4">
              <div className="text-red-500">Connection Failed</div>
              <div className="text-muted-foreground">{error}</div>
              <Button onClick={connectToServer}>Try Again</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>
        <div>
          <h1 className="text-2xl font-bold">{connection.name}</h1>
          <div className="text-muted-foreground">{connection.username}@{connection.host}</div>
        </div>
      </div>

      {/* Navigation */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleHomeClick}>
                <Home className="h-4 w-4" />
              </Button>
              {currentPath !== '/' && (
                <Button variant="outline" size="sm" onClick={handleParentClick}>
                  ..
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setShowHidden(!showHidden)}
                className={showHidden ? 'bg-muted' : ''}
                title={showHidden ? 'Hide hidden files' : 'Show hidden files'}
              >
                {showHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
              <Button variant="outline" size="sm" onClick={() => loadFiles(currentPath)}>
                Refresh
              </Button>
            </div>
          </div>
          
          {/* Breadcrumbs */}
          <div className="flex items-center gap-1 text-sm">
            {getBreadcrumbs().map((crumb, index) => (
              <div key={crumb.path} className="flex items-center gap-1">
                {index > 0 && <ChevronRight className="h-3 w-3 text-muted-foreground" />}
                <button
                  className="hover:text-primary"
                  onClick={() => handleFolderClick(crumb.path)}
                >
                  {crumb.name}
                </button>
              </div>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : error ? (
            <div className="text-center py-8 text-red-500">{error}</div>
          ) : filteredFiles.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              {files.length === 0 ? 'This directory is empty' : 'No visible files (all files are hidden)'}
            </div>
          ) : (
            <div className="space-y-1">
              {filteredFiles.map((file) => (
                <div
                  key={file.path}
                  className={`group flex items-center gap-3 p-2 rounded-md hover:bg-muted transition-colors ${
                    file.isDir ? 'cursor-pointer' : 'cursor-default'
                  }`}
                  onClick={() => file.isDir && handleFolderClick(file.path)}
                >
                  <div className="flex-shrink-0">
                    {file.isDir ? (
                      <Folder className="h-5 w-5 text-blue-500" />
                    ) : (
                      <File className="h-5 w-5 text-gray-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{file.name}</div>
                    <div className="text-sm text-muted-foreground">
                      {file.permissions} • {file.modTime}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-sm text-muted-foreground">
                      {file.isDir ? 'Directory' : formatFileSize(file.size)}
                    </div>
                    {file.isDir && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenInCursor(file.path);
                        }}
                        className=""
                        title="Open in Cursor"
                      >
                        Open in Cursor
                        <ExternalLink className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}