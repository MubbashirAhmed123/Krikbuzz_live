import type { TeamInfo } from '../models/Match';

// Fictional teams for the always-live demo match.
// Players are in batting order. The last 5 players also bowl.
export const TEAM_A: TeamInfo = {
  name: 'Mumbai Mavericks',
  shortName: 'MUM',
  players: [
    'Arjun Mehta',
    'Rohan Iyer',
    'Kabir Shah',
    'Vikram Rao',
    'Dev Malhotra',
    'Sahil Khan',
    'Nikhil Joshi',
    'Imran Qureshi',
    'Aditya Kulkarni',
    'Pranav Desai',
    'Yash Thakur',
  ],
};

export const TEAM_B: TeamInfo = {
  name: 'Chennai Chargers',
  shortName: 'CHE',
  players: [
    'Karthik Raman',
    'Suresh Natarajan',
    'Vijay Subramanian',
    'Ashwin Pillai',
    'Rahul Menon',
    'Manoj Krishnan',
    'Ganesh Murthy',
    'Harish Balaji',
    'Lokesh Varma',
    'Senthil Kumar',
    'Arun Prakash',
  ],
};
