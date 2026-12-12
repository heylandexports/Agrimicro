/** Reference data used by registration, profile, pricing and scheme matching. */

export const STATES = [
  'Tamil Nadu',
  'Karnataka',
  'Kerala',
  'Andhra Pradesh',
  'Telangana',
  'Maharashtra',
  'Gujarat',
  'Madhya Pradesh',
  'Uttar Pradesh',
  'Punjab',
  'Haryana',
  'West Bengal',
  'Odisha',
  'Bihar',
  'Rajasthan',
  'Assam',
]

export const DISTRICTS: Record<string, string[]> = {
  'Tamil Nadu': [
    'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri', 'Dindigul',
    'Erode', 'Kallakurichi', 'Kancheepuram', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai',
    'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai', 'Ramanathapuram',
    'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi', 'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli',
    'Tirunelveli', 'Tirupathur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur', 'Vellore',
    'Viluppuram', 'Virudhunagar',
  ],
  Karnataka: ['Bengaluru Rural', 'Belagavi', 'Ballari', 'Davangere', 'Dharwad', 'Kalaburagi', 'Mandya', 'Mysuru', 'Tumakuru'],
  Kerala: ['Alappuzha', 'Ernakulam', 'Idukki', 'Kannur', 'Kasaragod', 'Kollam', 'Kottayam', 'Kozhikode', 'Palakkad', 'Thrissur', 'Thiruvananthapuram', 'Wayanad'],
  'Andhra Pradesh': ['Anantapur', 'Chittoor', 'East Godavari', 'Guntur', 'Krishna', 'Kurnool', 'Nellore', 'Prakasam', 'Visakhapatnam'],
  Telangana: ['Adilabad', 'Karimnagar', 'Khammam', 'Nalgonda', 'Nizamabad', 'Rangareddy', 'Warangal'],
  Maharashtra: ['Ahmednagar', 'Amravati', 'Aurangabad', 'Jalgaon', 'Kolhapur', 'Latur', 'Nanded', 'Nashik', 'Pune', 'Sangli', 'Solapur', 'Yavatmal'],
  Gujarat: ['Ahmedabad', 'Anand', 'Bhavnagar', 'Junagadh', 'Kheda', 'Mehsana', 'Rajkot', 'Sabarkantha', 'Vadodara'],
  'Madhya Pradesh': ['Bhopal', 'Gwalior', 'Indore', 'Jabalpur', 'Narmadapuram', 'Sagar', 'Ujjain', 'Vidisha'],
  'Uttar Pradesh': ['Agra', 'Aligarh', 'Bareilly', 'Kanpur Nagar', 'Lucknow', 'Meerut', 'Moradabad', 'Muzaffarnagar', 'Varanasi'],
  Punjab: ['Amritsar', 'Bathinda', 'Firozpur', 'Jalandhar', 'Ludhiana', 'Patiala', 'Sangrur'],
  Haryana: ['Ambala', 'Hisar', 'Jind', 'Karnal', 'Kurukshetra', 'Rohtak', 'Sirsa', 'Sonipat'],
  'West Bengal': ['Bankura', 'Bardhaman', 'Birbhum', 'Hooghly', 'Malda', 'Murshidabad', 'Nadia', 'Purba Medinipur'],
  Odisha: ['Balasore', 'Bhadrak', 'Cuttack', 'Ganjam', 'Khordha', 'Puri', 'Sambalpur'],
  Bihar: ['Bhagalpur', 'Darbhanga', 'Gaya', 'Muzaffarpur', 'Nalanda', 'Patna', 'Purnia', 'Samastipur'],
  Rajasthan: ['Ajmer', 'Alwar', 'Bikaner', 'Ganganagar', 'Jaipur', 'Jodhpur', 'Kota', 'Udaipur'],
  Assam: ['Barpeta', 'Cachar', 'Dibrugarh', 'Jorhat', 'Kamrup', 'Nagaon', 'Sonitpur'],
}

export const CROPS_BY_CATEGORY: Record<string, string[]> = {
  Vegetables: ['Tomato', 'Brinjal', 'Onion', 'Potato', 'Chilli', 'Cabbage', 'Cauliflower', 'Okra (lady finger)', 'Bitter gourd', 'Snake gourd', 'Beans', 'Carrot', 'Beetroot', 'Drumstick'],
  Fruits: ['Banana', 'Mango', 'Coconut', 'Guava', 'Papaya', 'Lemon', 'Pomegranate', 'Watermelon', 'Jackfruit', 'Sapota'],
  Grains: ['Paddy', 'Wheat', 'Maize', 'Ragi (finger millet)', 'Bajra', 'Jowar', 'Little millet', 'Barnyard millet'],
  Pulses: ['Black gram (urad)', 'Green gram (moong)', 'Red gram (tur)', 'Bengal gram (chana)', 'Horse gram', 'Cowpea'],
  Oilseeds: ['Groundnut', 'Sesame', 'Sunflower', 'Coconut (copra)', 'Mustard', 'Castor'],
  Spices: ['Turmeric', 'Coriander', 'Black pepper', 'Cardamom', 'Curry leaf', 'Tamarind', 'Ginger', 'Garlic'],
  Flowers: ['Jasmine', 'Chrysanthemum', 'Marigold', 'Rose', 'Tuberose', 'Crossandra'],
  'Organic produce': ['Organic tomato', 'Organic paddy', 'Organic turmeric', 'Organic banana', 'Organic vegetables'],
  'Other agricultural products': ['Sugarcane', 'Cotton', 'Fodder grass', 'Vermicompost', 'Nursery seedlings'],
}

export const ALL_CROPS: string[] = Object.values(CROPS_BY_CATEGORY).flat()

export const IRRIGATION_TYPES = ['Rain-fed', 'Canal', 'Borewell', 'Drip irrigation', 'Sprinkler', 'Tank / pond'] as const
export const FARMING_METHODS = ['Conventional', 'Organic', 'Natural farming', 'Mixed'] as const
export const LAND_OWNERSHIP = ['Owned', 'Leased', 'Shared / joint', 'Not disclosed'] as const
export const FARMER_CATEGORIES = ['Small / marginal', 'Semi-medium', 'Medium', 'Large'] as const

/**
 * Official help numbers published by the Government of India / Tamil Nadu.
 * These are routing numbers, not a confirmed case-tracking integration — the UI
 * says so explicitly. Verify locally before relying on them in an emergency.
 */
export const HELPLINES = [
  { label: 'National emergency', number: '112', note: 'Police, fire and ambulance — single emergency number' },
  { label: 'Ambulance', number: '108', note: 'Emergency ambulance service (Tamil Nadu)' },
  { label: 'Fire and rescue', number: '101', note: 'Fire and rescue services' },
  { label: 'Disaster management', number: '1078', note: 'NDMA / state disaster control room helpline' },
  { label: 'Kisan Call Centre', number: '1800-180-1551', note: 'Free agricultural advisory, 6 am – 10 pm, all days' },
  { label: 'District agriculture office', number: 'Ask at your block office', note: 'Subsidy, scheme and crop-loss verification' },
]
