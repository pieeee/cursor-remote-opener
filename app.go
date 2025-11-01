package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/ssh"
)

// Connection represents an SSH connection configuration
type Connection struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Host      string `json:"host"`
	Username  string `json:"username"`
	Password  string `json:"password,omitempty"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

// ConnectionForm represents the form data for creating/editing connections
type ConnectionForm struct {
	Name     string `json:"name"`
	Host     string `json:"host"`
	Username string `json:"username"`
	Password string `json:"password,omitempty"`
}

// FileInfo represents a file or directory
type FileInfo struct {
	Name        string `json:"name"`
	Path        string `json:"path"`
	IsDir       bool   `json:"isDir"`
	Size        int64  `json:"size"`
	ModTime     string `json:"modTime"`
	Permissions string `json:"permissions"`
}

// SSHSession represents an active SSH connection
type SSHSession struct {
	ConnectionID string
	Client       *ssh.Client
	CurrentPath  string
}

// SSHConnectionResult represents the result of an SSH connection attempt
type SSHConnectionResult struct {
	Success     bool   `json:"success"`
	Message     string `json:"message"`
	CurrentPath string `json:"currentPath"`
}

// App struct
type App struct {
	ctx         context.Context
	sshSessions map[string]*SSHSession
}

// NewApp creates a new App application struct
func NewApp() *App {
	return &App{
		sshSessions: make(map[string]*SSHSession),
	}
}

// startup is called when the app starts. The context is saved
// so we can call the runtime methods
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}


// getConfigDir returns the directory for storing app configuration
func (a *App) getConfigDir() (string, error) {
	// Get the executable path
	exePath, err := os.Executable()
	if err != nil {
		return "", fmt.Errorf("failed to get executable path: %v", err)
	}
	
	// Use the directory where the executable is located
	appDir := filepath.Dir(exePath)
	configDir := filepath.Join(appDir, "config")
	
	err = os.MkdirAll(configDir, 0755)
	if err != nil {
		return "", fmt.Errorf("failed to create config directory %s: %v", configDir, err)
	}
	return configDir, nil
}

// getConnectionsFile returns the path to the connections file
func (a *App) getConnectionsFile() (string, error) {
	configDir, err := a.getConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(configDir, "connections.json"), nil
}

// GetConnections returns all saved connections
func (a *App) GetConnections() ([]Connection, error) {
	filePath, err := a.getConnectionsFile()
	if err != nil {
		return nil, err
	}

	data, err := os.ReadFile(filePath)
	if os.IsNotExist(err) {
		return []Connection{}, nil
	}
	if err != nil {
		return nil, err
	}

	var connections []Connection
	err = json.Unmarshal(data, &connections)
	return connections, err
}

// SaveConnections saves connections to file
func (a *App) SaveConnections(connections []Connection) error {
	filePath, err := a.getConnectionsFile()
	if err != nil {
		return fmt.Errorf("failed to get connections file path: %v", err)
	}

	data, err := json.MarshalIndent(connections, "", "  ")
	if err != nil {
		return fmt.Errorf("failed to marshal connections: %v", err)
	}

	err = os.WriteFile(filePath, data, 0644)
	if err != nil {
		return fmt.Errorf("failed to write connections file %s: %v", filePath, err)
	}

	return nil
}

// AddConnection adds a new connection
func (a *App) AddConnection(form ConnectionForm) (Connection, error) {
	connections, err := a.GetConnections()
	if err != nil {
		return Connection{}, fmt.Errorf("failed to get existing connections: %v", err)
	}

	now := time.Now().Format(time.RFC3339)
	newConnection := Connection{
		ID:        uuid.New().String(),
		Name:      form.Name,
		Host:      form.Host,
		Username:  form.Username,
		Password:  form.Password,
		CreatedAt: now,
		UpdatedAt: now,
	}

	connections = append(connections, newConnection)
	err = a.SaveConnections(connections)
	if err != nil {
		return Connection{}, fmt.Errorf("failed to save connections: %v", err)
	}
	
	return newConnection, nil
}

// UpdateConnection updates an existing connection
func (a *App) UpdateConnection(id string, form ConnectionForm) (Connection, error) {
	connections, err := a.GetConnections()
	if err != nil {
		return Connection{}, err
	}

	for i, conn := range connections {
		if conn.ID == id {
			connections[i].Name = form.Name
			connections[i].Host = form.Host
			connections[i].Username = form.Username
			connections[i].Password = form.Password
			connections[i].UpdatedAt = time.Now().Format(time.RFC3339)
			err = a.SaveConnections(connections)
			return connections[i], err
		}
	}

	return Connection{}, fmt.Errorf("connection with ID %s not found", id)
}

// DeleteConnection removes a connection
func (a *App) DeleteConnection(id string) error {
	connections, err := a.GetConnections()
	if err != nil {
		return err
	}

	for i, conn := range connections {
		if conn.ID == id {
			connections = append(connections[:i], connections[i+1:]...)
			return a.SaveConnections(connections)
		}
	}

	return fmt.Errorf("connection with ID %s not found", id)
}

// GetConnection returns a specific connection by ID
func (a *App) GetConnection(id string) (Connection, error) {
	connections, err := a.GetConnections()
	if err != nil {
		return Connection{}, err
	}

	for _, conn := range connections {
		if conn.ID == id {
			return conn, nil
		}
	}

	return Connection{}, fmt.Errorf("connection with ID %s not found", id)
}

// ConnectSSH establishes an SSH connection to a server
func (a *App) ConnectSSH(connectionID string) (SSHConnectionResult, error) {
	connection, err := a.GetConnection(connectionID)
	if err != nil {
		return SSHConnectionResult{Success: false, Message: "Connection not found"}, err
	}

	// Close existing session if any
	if session, exists := a.sshSessions[connectionID]; exists {
		session.Client.Close()
		delete(a.sshSessions, connectionID)
	}

	// Create SSH client config
	config := &ssh.ClientConfig{
		User:            connection.Username,
		Auth:            []ssh.AuthMethod{},
		HostKeyCallback: ssh.InsecureIgnoreHostKey(), // TODO: Implement proper host key verification
		Timeout:         10 * time.Second,
	}

	// Add password authentication if provided
	if connection.Password != "" {
		config.Auth = append(config.Auth, ssh.Password(connection.Password))
	}

	// Add default port if not specified
	host := connection.Host
	if !strings.Contains(host, ":") {
		host = net.JoinHostPort(host, "22")
	}

	// Establish SSH connection
	client, err := ssh.Dial("tcp", host, config)
	if err != nil {
		return SSHConnectionResult{Success: false, Message: fmt.Sprintf("Failed to connect: %v", err)}, err
	}

	// Get home directory
	session, err := client.NewSession()
	if err != nil {
		client.Close()
		return SSHConnectionResult{Success: false, Message: "Failed to create session"}, err
	}

	output, err := session.Output("pwd")
	session.Close()
	if err != nil {
		client.Close()
		return SSHConnectionResult{Success: false, Message: "Failed to get current directory"}, err
	}

	currentPath := strings.TrimSpace(string(output))

	// Store the session
	a.sshSessions[connectionID] = &SSHSession{
		ConnectionID: connectionID,
		Client:       client,
		CurrentPath:  currentPath,
	}

	return SSHConnectionResult{Success: true, Message: "Connected successfully", CurrentPath: currentPath}, nil
}

// DisconnectSSH closes an SSH connection
func (a *App) DisconnectSSH(connectionID string) error {
	if session, exists := a.sshSessions[connectionID]; exists {
		session.Client.Close()
		delete(a.sshSessions, connectionID)
		return nil
	}
	return fmt.Errorf("no active session found for connection %s", connectionID)
}

// ListFiles lists files and directories in the specified path
func (a *App) ListFiles(connectionID, path string) ([]FileInfo, error) {
	session, exists := a.sshSessions[connectionID]
	if !exists {
		return nil, fmt.Errorf("no active SSH session for connection %s", connectionID)
	}

	// Create new SSH session for command execution
	sshSession, err := session.Client.NewSession()
	if err != nil {
		return nil, fmt.Errorf("failed to create SSH session: %v", err)
	}
	defer sshSession.Close()

	// Use ls -la to get detailed file information
	cmd := fmt.Sprintf("ls -la '%s'", path)
	output, err := sshSession.Output(cmd)
	if err != nil {
		return nil, fmt.Errorf("failed to list files: %v", err)
	}

	return a.parseFileList(string(output), path), nil
}

// ChangeDirectory changes the current working directory
func (a *App) ChangeDirectory(connectionID, path string) (string, error) {
	session, exists := a.sshSessions[connectionID]
	if !exists {
		return "", fmt.Errorf("no active SSH session for connection %s", connectionID)
	}

	// Create new SSH session for command execution
	sshSession, err := session.Client.NewSession()
	if err != nil {
		return "", fmt.Errorf("failed to create SSH session: %v", err)
	}
	defer sshSession.Close()

	// Change directory and get the new path
	cmd := fmt.Sprintf("cd '%s' && pwd", path)
	output, err := sshSession.Output(cmd)
	if err != nil {
		return "", fmt.Errorf("failed to change directory: %v", err)
	}

	newPath := strings.TrimSpace(string(output))
	session.CurrentPath = newPath

	return newPath, nil
}

// parseFileList parses the output of ls -la command
func (a *App) parseFileList(output, basePath string) []FileInfo {
	lines := strings.Split(output, "\n")
	var files []FileInfo

	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "total") {
			continue
		}

		fields := strings.Fields(line)
		if len(fields) < 9 {
			continue
		}

		permissions := fields[0]
		if permissions[0] == 'l' {
			// Skip symbolic links for now
			continue
		}

		size := int64(0)
		if len(fields) >= 5 {
			// Try to parse size (field 4 for files)
			if s, err := fmt.Sscanf(fields[4], "%d", &size); err != nil || s != 1 {
				size = 0
			}
		}

		// File name is the last field(s) - join in case of spaces
		name := strings.Join(fields[8:], " ")
		if name == "." || name == ".." {
			continue
		}

		// Construct full path
		fullPath := filepath.Join(basePath, name)
		if basePath == "/" {
			fullPath = "/" + name
		}

		// Month, day, time/year are typically in fields 5, 6, 7
		modTime := ""
		if len(fields) >= 8 {
			modTime = strings.Join(fields[5:8], " ")
		}

		files = append(files, FileInfo{
			Name:        name,
			Path:        fullPath,
			IsDir:       permissions[0] == 'd',
			Size:        size,
			ModTime:     modTime,
			Permissions: permissions,
		})
	}

	// Sort directories first, then files
	sort.Slice(files, func(i, j int) bool {
		if files[i].IsDir != files[j].IsDir {
			return files[i].IsDir
		}
		return files[i].Name < files[j].Name
	})

	return files
}

// findCursorExecutable tries to find the cursor executable in common locations
func (a *App) findCursorExecutable() (string, error) {
	// Common locations where cursor might be installed
	commonPaths := []string{
		"/usr/local/bin/cursor",
		"/opt/cursor/cursor",
		"/Applications/Cursor.app/Contents/Resources/app/bin/cursor",
		"/snap/bin/cursor",
		os.ExpandEnv("$HOME/.local/bin/cursor"),
		os.ExpandEnv("$HOME/bin/cursor"),
	}

	// First, try to find cursor in PATH
	if cursorPath, err := exec.LookPath("cursor"); err == nil {
		return cursorPath, nil
	}

	// If not in PATH, check common installation locations
	for _, path := range commonPaths {
		if _, err := os.Stat(path); err == nil {
			return path, nil
		}
	}

	return "", fmt.Errorf("cursor executable not found. Please ensure Cursor is installed and in PATH")
}

// OpenInCursor opens a directory in Cursor using SSH remote functionality
func (a *App) OpenInCursor(connectionID, path string) error {
	connection, err := a.GetConnection(connectionID)
	if err != nil {
		return fmt.Errorf("connection not found: %v", err)
	}

	// Find cursor executable
	cursorPath, err := a.findCursorExecutable()
	if err != nil {
		return err
	}

	// Create SSH remote identifier: ssh-remote+username@host
	sshRemote := fmt.Sprintf("ssh-remote+%s@%s", connection.Username, connection.Host)

	// Execute cursor command with remote SSH
	cmd := exec.Command(cursorPath, "--remote", sshRemote, path)

	if err := cmd.Run(); err != nil {
		return fmt.Errorf("failed to open in cursor: %v", err)
	}

	return nil
}
