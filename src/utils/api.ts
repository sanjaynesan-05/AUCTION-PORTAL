const API_BASE_URL = 'https://auction-portal-1.onrender.com/api';

export async function fetchFromBackend(endpoint: string, options: RequestInit = {}) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...options.headers,
        },
    });
    if (!response.ok) {
        // Surface FastAPI's `detail` message (e.g. "Insufficient purse") when present
        let message = `API Error: ${response.status} ${response.statusText}`;
        try {
            const body = await response.json();
            if (typeof body?.detail === 'string') message = body.detail;
        } catch {
            // Non-JSON error body: keep the status text
        }
        throw new Error(message);
    }
    return response.json();
}

// The backend works in rupees; the UI works in lakhs.
export const LAKH = 100000;
export const toRupees = (lakhs: number) => Math.round(lakhs * LAKH);
export const toLakhs = (rupees: number | string) => Number(rupees) / LAKH;

export const socketUrl = 'wss://auction-portal-1.onrender.com/ws';


export interface BackendPlayer {
    id: string;
    name: string;
    role: string;
    nationality: string;
    age: number;
    image: string;
    is_sold: boolean;
    team_id: string | null;
    set_number: number;
    set_name: string;
}

export interface BackendTeam {
    id: string;
    name: string;
    code: string;
    logo_url: string;
    color: string;
    primary_color: string;
    secondary_color: string;
    purse_balance: number;
    total_points: number;
    players_count: number;
}

export interface AuctionState {
    status: string;
    current_player_id: string | null;
    current_bid: number;
    current_bidder_id: string | null;
    remaining_players_count: number;
}
