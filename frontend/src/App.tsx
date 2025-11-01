import { useState } from 'react';
import { ConnectionList } from './components/ConnectionList';
import { FileExplorer } from './components/FileExplorer';
import { main } from '../wailsjs/go/models';

function App() {
  const [currentView, setCurrentView] = useState<'connections' | 'explorer'>('connections');
  const [selectedConnection, setSelectedConnection] = useState<main.Connection | null>(null);

  const handleConnect = (connection: main.Connection) => {
    setSelectedConnection(connection);
    setCurrentView('explorer');
  };

  const handleBack = () => {
    setCurrentView('connections');
    setSelectedConnection(null);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8">
        {currentView === 'connections' ? (
          <ConnectionList onConnect={handleConnect} />
        ) : selectedConnection ? (
          <FileExplorer connection={selectedConnection} onBack={handleBack} />
        ) : null}
      </div>
    </div>
  )
}

export default App