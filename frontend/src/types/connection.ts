export interface Connection {
  id: string;
  name: string;
  host: string;
  username: string;
  password?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectionForm {
  name: string;
  host: string;
  username: string;
  password?: string;
}