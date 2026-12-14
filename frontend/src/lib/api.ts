

export interface Estate {
  id: number;
  name: string;
  name_en: string;
  district: string;
  region: string;
  nearest_mtr: string;
  mtr_walk_minutes: number;
  total_units: number;
  building_age_years: number;
  developer: string;
  developer_info?: {
    rating: string;
    label: string;
    name_zh: string;
    description: string;
    pros: string[];
    cons: string[];
  };
  school_net: string;
  school_net_info?: {
    name_zh: string;
    district: string;
    description: string;
    top_schools: { name: string; type: "官立" | "津貼" | "直資" }[];
  };
  avg_price_per_sqft: number;
  facilities: string[];
  unit_layouts: string[];
  phases: number;
  transaction_count_30d: number;
  is_group: boolean;
  member_estates: number[];
  members?: Estate[];
  price_range?: { min: number; max: number };
  price_history?: PriceHistoryPoint[];
  pros?: string[];
  cons?: string[];
  user_complaints?: string[];
  risk_factors?: {
    maintenance_cost: string;
    noise_level: string;
    pest_risk: string;
    elevator_reliability: string;
    resale_difficulty: string;
  };
  listing_count?: number;
}

export interface Listing {
  id: number;
  estate_id: number;
  phase: string;
  block: string;
  floor: string;
  flat: string;
  rooms: string;
  area_sqft: number;
  price: number;
  price_per_sqft: number;
  direction: string;
  source: string;
  listing_url: string;
  listed_date: string;
  value_score: number;
  estate_name: string;
  overall_orientation: string;
  room_windows: string[] | { name: string; window_facing: string }[];
}

export interface RankedListing {
  listing_id: number;
  estate_name: string;
  address: string;
  rooms: string;
  area_sqft: number;
  price: number;
  price_per_sqft: number;
  value_score: number;
  overall_orientation: string;
  room_windows: string[] | { name: string; window_facing: string }[];
  score_breakdown: ScoreBreakdown;
}

export interface ScoreBreakdown {
  price_vs_historical: number;
  price_vs_peers: number;
  rental_yield: number;
  location: number;
  building_condition: number;
  risk_penalty: number;
}

export interface Transaction {
  id: number;
  estate_id: number;
  date: string;
  phase: string;
  block: string;
  floor: string;
  flat: string;
  rooms: string;
  area_sqft: number;
  price: number;
  price_per_sqft: number;
  source: string;
  estate_name?: string;
}

export interface CompareItem {
  id: number;
  estate_name: string;
  phase: string;
  block: string;
  floor: string;
  flat: string;
  rooms: string;
  area_sqft: number;
  price: number;
  price_per_sqft: number;
  mtr_walk_minutes: number;
  value_score: number;
  cash_flow: {
    estimated_monthly_rent: number;
    monthly_mortgage: number;
    net_monthly_cashflow: number;
    annual_yield_pct: number;
    mortgage_rate_pct: number;
    yield_vs_mortgage: number;
    is_positive_cashflow: boolean;
  };
  stress_test: {
    monthly_mortgage: number;
    months_unemployed: number;
    savings_needed: number;
    breakeven_months: number;
    passes_stress_test: boolean;
    rent_covers_mortgage: boolean;
  };
  transaction_costs: {
    stamp_duty: number;
    agent_fee: number;
    lawyer_fee: number;
    total_upfront_cost: number;
    stamp_duty_pct: number;
  };
  bank_valuation: {
    estimated_value: number;
    lenders_ltv: number;
    max_loan: number;
    min_downpayment: number;
  };
  investment_score: {
    score: number;
    verdict: string;
  };
  estate_pros?: string[];
  estate_cons?: string[];
  risk_factors?: {
    maintenance_cost: string;
    noise_level: string;
    pest_risk: string;
    elevator_reliability: string;
    resale_difficulty: string;
  };
  developer?: string;
  developer_info?: {
    rating: string;
    label: string;
    name_zh: string;
    description: string;
    pros: string[];
    cons: string[];
  };
}

export interface FloorPlan {
  id: number;
  estate_id: number;
  block: string;
  flat: string;
  image_path: string;
  image_url: string | null;
  compass_found: boolean;
  compass_direction: string;
  rooms: string[] | { name: string; window_facing: string }[];
  room_details: RoomDetail[] | null;
  overall_orientation: string;
  lighting_advice: string | null;
  analyzed_at: string | null;
  min_area: number | null;
  max_area: number | null;
  bedroom_category: string | null;
  matched_centanet_type: string | null;
}

export interface RoomDetail {
  name: string;
  type: string;
  position: string;
  has_window: boolean;
  window_side: string | null;
  window_facing: string | null;
  width_mm: number | null;
  length_mm: number | null;
  area_sqft: number | null;
}

export interface PriceHistoryPoint {
  month: string;
  avg_price_per_sqft: number;
  volume: number;
  avg_psf_1房?: number | null;
  avg_psf_2房?: number | null;
  avg_psf_3房?: number | null;
}

export interface PropertyIndexPoint {
  date: string;
  index_type: string;
  value: number;
  change_week_pct: number | null;
  change_month_pct: number | null;
  region: string;
  unit_size: string;
}

export interface PropertyIndexLatest {
  CCL?: {
    date: string;
    value: number;
    change_week_pct: number | null;
    change_month_pct: number | null;
  };
  CCI?: {
    date: string;
    value: number;
    change_week_pct: number | null;
    change_month_pct: number | null;
  };
}

export interface NewProperty {
  id: number;
  name: string;
  district: string;
  developer: string;
  status: string;
  first_sale_date: string | null;
  first_price_list_date: string | null;
  estimated_completion: string | null;
  starting_price: number | null;
  price_per_sqft: number | null;
  price_per_sqft_2room: number | null;
  unit_count: number | null;
  property_url: string;
  peer_estates: { name: string; avg_price_per_sqft: number }[];
}

export interface NewPropertyPriceList {
  id: number;
  date: string;
  number: string;
  pdf_url: string;
}

export interface NewPropertyTransaction {
  id: number;
  sale_date: string;
  address: string;
  layout: string;
  price: number;
  area_sqft: number;
  price_per_sqft: number;
}

export interface RoomTrendData {
  month: string;
  avg_price_per_sqft: number;
  volume: number;
}

export interface RoomGroup {
  data: RoomTrendData[];
  avg_price_per_sqft: number;
  avg_rent_per_sqft: number;
  rental_yield_pct: number;
  mortgage_rate_pct: number;
  yield_to_mortgage_ratio: number;
  count: number;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

async function fetchAPI<T>(endpoint: string, params?: Record<string, string | number | undefined>): Promise<T> {
  const url = new URL(`${API_BASE}${endpoint}`);
  if (params) {
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== "") {
        url.searchParams.set(key, String(val));
      }
    });
  }
  const res = await fetch(url.toString(), { cache: "no-store" });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export const api = {
  getEstates: () => fetchAPI<Estate[]>("/estates"),
  getEstate: (id: number) => fetchAPI<Estate>(`/estates/${id}`),
  getListings: (params?: Record<string, string | number | undefined>) =>
    fetchAPI<{ total: number; listings: Listing[] }>("/listings", params),
  getRanking: (params?: Record<string, string | number | undefined>) =>
    fetchAPI<{ ranked: RankedListing[] }>("/ranking", params),
  getTransactions: (estateId: number, limit = 50) =>
    fetchAPI<{ transactions: Transaction[] }>("/transactions", { estate_id: estateId, limit: limit.toString() }),
  getChartData: (estateId: number, period = "3y") =>
    fetchAPI<{ estate_name: string; period: string; data: PriceHistoryPoint[] }>(`/chart/${estateId}`, { period }),
  getChartDataByRoom: (estateId: number, period = "3y") =>
    fetchAPI<{ estate_id: number; period: string; data: { month: string; avg_psf_1房: number | null; avg_psf_2房: number | null; avg_psf_3房: number | null }[] }>(`/chart-by-room/${estateId}`, { period }),
  compare: (ids: number[]) =>
    fetchAPI<{ listings: CompareItem[] }>("/compare", { ids: ids.join(",") }),
  getTransactionsByRoom: () =>
    fetchAPI<Record<string, RoomGroup>>("/transactions/by-room"),
  getTransactionsByRoomEstate: (estateId: number) =>
    fetchAPI<{ estate_name: string; rooms: Record<string, RoomGroup> }>(`/transactions/by-room/${estateId}`),
  getFloorPlans: (estateId: number) =>
    fetchAPI<{ floor_plans: FloorPlan[] }>(`/floor-plans/${estateId}`),
  getInvestmentAnalysis: (estateId: number, price?: number, area?: number) => {
    const params: Record<string, string> = {};
    if (price) params.price = price.toString();
    if (area) params.area = area.toString();
    return fetchAPI<{
      estate_id: number;
      estate_name: string;
      rent_per_sqft: number;
      cash_flow: {
        estimated_monthly_rent: number;
        monthly_mortgage: number;
        net_monthly_cashflow: number;
        annual_yield_pct: number;
        mortgage_rate_pct: number;
        yield_vs_mortgage: number;
        is_positive_cashflow: boolean;
      } | null;
      stress_test: {
        monthly_mortgage: number;
        months_unemployed: number;
        savings_needed: number;
        breakeven_months: number;
        passes_stress_test: boolean;
        rent_covers_mortgage: boolean;
      } | null;
      transaction_costs: {
        stamp_duty: number;
        agent_fee: number;
        lawyer_fee: number;
        total_upfront_cost: number;
        stamp_duty_pct: number;
      } | null;
      bank_valuation: {
        estimated_value: number;
        lenders_ltv: number;
        max_loan: number;
        min_downpayment: number;
      } | null;
      investment_score: {
        score: number;
        verdict: string;
      } | null;
      pros: string[];
      cons: string[];
      risk_factors: {
        maintenance_cost: string;
        noise_level: string;
        pest_risk: string;
        elevator_reliability: string;
        resale_difficulty: string;
      };
    }>("/investment-analysis/" + estateId, params);
  },
  getPropertyIndex: (params?: { index_type?: string; region?: string; unit_size?: string; months?: number }) =>
    fetchAPI<PropertyIndexPoint[]>("/property-index", params),
  getPropertyIndexLatest: () =>
    fetchAPI<PropertyIndexLatest>("/property-index/latest"),
  getNewProperties: (params?: { district?: string; status?: string }) =>
    fetchAPI<NewProperty[]>("/new-properties", params),
  getNewPropertyPriceLists: (propertyId: number) =>
    fetchAPI<NewPropertyPriceList[]>(`/new-properties/${propertyId}/price-lists`),
  getNewPropertyTransactions: (propertyId: number) =>
    fetchAPI<NewPropertyTransaction[]>(`/new-properties/${propertyId}/transactions`),
};

// ── Floorplan-to-3D Integration ──────────────────────────────────────────

const FLOORPLAN_3D_BASE = process.env.NEXT_PUBLIC_FLOORPLAN_3D_URL || "http://localhost:8001";

export interface SegmentationPolygon {
  outer: [number, number][];
  holes?: [number, number][][];
}

export interface SegmentationResult {
  canvas_size: [number, number];
  content_rect: [number, number, number, number];
  polygons: {
    wall?: SegmentationPolygon[];
    door?: SegmentationPolygon[];
    window?: SegmentationPolygon[];
  };
}

export const floorplan3dApi = {
  /**
   * Extract polygons from a floor plan image (SVG or PNG).
   * Calls the Yytsi/floorplan-to-3d sidecar service.
   */
  async extract(file: File): Promise<SegmentationResult> {
    const formData = new FormData();
    formData.append("file", file);
    
    const res = await fetch(`${FLOORPLAN_3D_BASE}/extract`, {
      method: "POST",
      body: formData,
    });
    
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Extraction failed (${res.status}): ${text}`);
    }
    
    return res.json();
  },

  /**
   * Check if the floorplan-to-3d service is healthy.
   */
  async healthCheck(): Promise<boolean> {
    try {
      const res = await fetch(`${FLOORPLAN_3D_BASE}/healthz`);
      const data = await res.json();
      return data.ok === true;
    } catch {
      return false;
    }
  },
};
