
import { supabase } from '@/lib/supabase'
import { estimateRepairCost } from '@/lib/repair-cost-data'

export type Complexity = 'Low' | 'Medium' | 'High'

export type RequestStatus =
  | 'Pending review'
  | 'Diagnosed'
  | 'Assigned'
  | 'In progress'
  | 'Completed'

export type UserRole = 'Customer' | 'Technician' | 'Administrator'

export type PaymentMethod = 'UPI' | 'Card' | 'Net Banking'

export type PaymentStatus = 'unpaid' | 'paid' | 'failed'

export interface Recommendation {
  skills: string[]
  tools: string[]
  parts: string[]
  technicianId?: string
}

export interface FirstTimeFixPrediction {
  probability: number
  simulated: boolean
}

export interface Diagnosis {
  summary: string
  category: string
  likelyFault: string
  alternativeCauses: string[]
  diagnosticSteps: string[]
  safetyPrecautions: string[]
  complexity: Complexity
  confidence: number
  questions: string[]
  recommendation: Recommendation
  firstTimeFix: FirstTimeFixPrediction
  simulated: boolean
  unavailable?: boolean
}

export interface JobOutcome {
  status: RequestStatus
  actualMinutes?: number
  resourcesUsed?: string
  repeatVisit?: boolean
  notes?: string
}

export interface Assignment {
  technicianId: string
  assignedAt: string
}

export interface ServiceRequest {
  id: string
  customerId: string
  customer: string
  email: string
  category: string
  description: string
  submittedAt: string
  status: RequestStatus
  diagnosis: Diagnosis
  assignment?: Assignment
  outcome?: JobOutcome
  customerAddress: string
  customerLatitude: number | null
  customerLongitude: number | null
  declinedBy: string[]
  estimatedCostMin: number | null
  estimatedCostMax: number | null
  estimatedPartsCost: number | null
  estimatedLabourCost: number | null
  costEstimationMethod: string | null
  finalBillAmount: number | null
  paymentStatus: PaymentStatus
  paymentMethod: PaymentMethod | null
  paymentReference: string | null
  paidAt: string | null
  photoPath: string | null
}

export interface Technician {
  id: string
  name: string
  email: string
  skills: string[]
  availability: string
}

export interface TechnicianRating {
  id: string
  requestId: string
  customerId: string
  technicianId: string
  rating: number
  review: string
  createdAt: string
}

const MAX_PHOTO_SIZE = 5 * 1024 * 1024

const ALLOWED_PHOTO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp'
]

const stringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : []

const numberInRange = (
  value: unknown,
  fallback: number
): number => {
  const number = Number(value)

  if (!Number.isFinite(number)) return fallback

  return Math.max(0, Math.min(100, number))
}

const mapRating = (row: any): TechnicianRating => ({
  id: row.id,
  requestId: row.request_id,
  customerId: row.customer_id,
  technicianId: row.technician_id,
  rating: Number(row.rating),
  review: row.review || '',
  createdAt: row.created_at
})

const makeUnavailableDiagnosis = (
  category: string
): Diagnosis => ({
  summary:
    'AI diagnosis is currently unavailable. Your repair request has been submitted successfully. A technician will inspect the reported issue.',
  category,
  likelyFault: 'Pending technician inspection',
  alternativeCauses: [],
  diagnosticSteps: [],
  safetyPrecautions: [
    'Switch off the appliance if it shows signs of electrical damage, smoke, burning smell or unusual overheating.',
    'Do not open electrical or internal appliance components yourself.',
    'Wait for a qualified technician to inspect the appliance.'
  ],
  complexity: 'Medium',
  confidence: 0,
  questions: [],
  recommendation: {
    skills: [],
    tools: [],
    parts: []
  },
  firstTimeFix: {
    probability: 0,
    simulated: false
  },
  simulated: false,
  unavailable: true
})

const makeDiagnosis = (
  category: string,
  description: string
): Diagnosis => {
  const complexity: Complexity =
    description.length < 45 ? 'High' : 'Medium'

  const confidence = description.length < 45 ? 61 : 84

  const fault =
    category === 'AC Repair'
      ? 'Airflow restriction or electrical component wear'
      : category === 'Plumbing'
        ? 'Localized fixture obstruction or seal wear'
        : category === 'Refrigerator Repair'
          ? 'Cooling system or evaporator component fault'
          : category === 'Washing Machine Repair'
            ? 'Drainage or control component fault'
            : 'Component wear or electrical connection fault'

  return {
    summary: `Symptoms may be consistent with ${fault.toLowerCase()}. A qualified technician should verify the issue before repair.`,
    category,
    likelyFault: fault,
    alternativeCauses: [],
    diagnosticSteps: [],
    safetyPrecautions: [
      'Switch off the appliance before inspection.',
      'A qualified technician should perform electrical or internal repairs.'
    ],
    complexity,
    confidence,
    questions:
      description.length < 45
        ? [
            'When did the issue first begin?',
            'Can you share the model number or any error code?'
          ]
        : [],
    recommendation: {
      skills: [category, 'Safety inspection'],
      tools: ['Multimeter', 'Technician hand-tool kit'],
      parts: ['Replacement component pending inspection']
    },
    firstTimeFix: {
      probability: confidence - 3,
      simulated: true
    },
    simulated: true
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => {
      const result = reader.result

      if (typeof result !== 'string') {
        reject(new Error('Could not read the selected photo.'))
        return
      }

      const base64 = result.split(',')[1]

      if (!base64) {
        reject(new Error('Could not process the selected photo.'))
        return
      }

      resolve(base64)
    }

    reader.onerror = () => {
      reject(new Error('Could not read the selected photo.'))
    }

    reader.readAsDataURL(file)
  })
}

function mapRequest(row: any): ServiceRequest {
  const savedDiagnosis = row.diagnosis

  const diagnosis: Diagnosis =
    savedDiagnosis && Object.keys(savedDiagnosis).length > 0
      ? {
          ...savedDiagnosis,
          summary: String(savedDiagnosis.summary || ''),
          category: String(savedDiagnosis.category || row.category),
          likelyFault: String(savedDiagnosis.likelyFault || ''),
          alternativeCauses: stringArray(
            savedDiagnosis.alternativeCauses
          ),
          diagnosticSteps: stringArray(
            savedDiagnosis.diagnosticSteps
          ),
          safetyPrecautions: stringArray(
            savedDiagnosis.safetyPrecautions
          ),
          questions: stringArray(savedDiagnosis.questions),
          complexity: ['Low', 'Medium', 'High'].includes(
            savedDiagnosis.complexity
          )
            ? savedDiagnosis.complexity
            : 'Medium',
          confidence: numberInRange(
            savedDiagnosis.confidence,
            50
          ),
          recommendation: {
            skills: stringArray(savedDiagnosis.recommendation?.skills),
            tools: stringArray(savedDiagnosis.recommendation?.tools),
            parts: stringArray(savedDiagnosis.recommendation?.parts),
            technicianId:
              savedDiagnosis.recommendation?.technicianId
          },
          firstTimeFix: {
            probability: numberInRange(
              savedDiagnosis.firstTimeFix?.probability,
              50
            ),
            simulated:
              savedDiagnosis.firstTimeFix?.simulated !== false
          },
          simulated: savedDiagnosis.simulated !== false,
          unavailable: savedDiagnosis.unavailable === true
        }
      : makeDiagnosis(row.category, row.description)

  return {
    id: row.id,
    customerId: row.customer_id,
    customer: row.customer_name || 'Customer',
    email: row.customer_email || '',
    category: row.category,
    description: row.description,
    submittedAt: row.created_at,
    status: row.status,
    diagnosis,

    assignment: row.assigned_technician_id
      ? {
          technicianId: row.assigned_technician_id,
          assignedAt: row.updated_at
        }
      : undefined,

    outcome: row.outcome || undefined,

    customerAddress: row.customer_address || '',

    customerLatitude:
      row.customer_latitude == null
        ? null
        : Number(row.customer_latitude),

    customerLongitude:
      row.customer_longitude == null
        ? null
        : Number(row.customer_longitude),

    declinedBy: row.declined_by || [],

    estimatedCostMin:
      row.estimated_cost_min == null
        ? null
        : Number(row.estimated_cost_min),

    estimatedCostMax:
      row.estimated_cost_max == null
        ? null
        : Number(row.estimated_cost_max),

    estimatedPartsCost:
      row.estimated_parts_cost == null
        ? null
        : Number(row.estimated_parts_cost),

    estimatedLabourCost:
      row.estimated_labour_cost == null
        ? null
        : Number(row.estimated_labour_cost),

    costEstimationMethod: row.cost_estimation_method || null,

    finalBillAmount:
      row.final_bill_amount == null
        ? null
        : Number(row.final_bill_amount),

    paymentStatus: row.payment_status || 'unpaid',
    paymentMethod: row.payment_method || null,
    paymentReference: row.payment_reference || null,
    paidAt: row.paid_at || null,

    photoPath: row.photo_path || null
  }
}

export async function loadRequests(): Promise<ServiceRequest[]> {
  const { data, error } = await supabase
    .from('service_requests_v2')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw error

  return (data || []).map(mapRequest)
}

export async function createRequest(input: {
  customerId: string
  customer: string
  email: string
  category: string
  description: string
  customerAddress: string
  customerLatitude: number
  customerLongitude: number
  photo?: File | null
}): Promise<ServiceRequest> {
  let photoPath: string | null = null
  let imageBase64: string | undefined

  if (input.photo) {
    if (!ALLOWED_PHOTO_TYPES.includes(input.photo.type)) {
      throw new Error('Please select a JPG, PNG or WEBP photo.')
    }

    if (input.photo.size > MAX_PHOTO_SIZE) {
      throw new Error('Photo size must not exceed 5 MB.')
    }

    imageBase64 = await fileToBase64(input.photo)
  }

  const requestId = crypto.randomUUID()

  if (input.photo) {
    const extension =
      input.photo.type === 'image/jpeg'
        ? 'jpg'
        : input.photo.type === 'image/png'
          ? 'png'
          : 'webp'

    photoPath = `${input.customerId}/${requestId}/photo.${extension}`

    const { error: uploadError } = await supabase.storage
      .from('repair-photos')
      .upload(photoPath, input.photo, {
        contentType: input.photo.type,
        cacheControl: '3600',
        upsert: false
      })

    if (uploadError) {
      throw new Error(
        `Photo upload failed: ${uploadError.message}`
      )
    }
  }

  let diagnosis = makeUnavailableDiagnosis(input.category)
  let requestStatus: RequestStatus = 'Pending review'

  const controller = new AbortController()

  const diagnosisTimeout = setTimeout(() => {
    controller.abort()
  }, 12000)

  try {
    const diagnosisResponse = await fetch('/api/diagnose', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      signal: controller.signal,
      body: JSON.stringify({
        category: input.category,
        description: input.description,
        ...(imageBase64
          ? {
              imageBase64,
              imageMimeType: input.photo?.type
            }
          : {})
      })
    })

    if (!diagnosisResponse.ok) {
      console.warn(
        'Gemini diagnosis unavailable:',
        diagnosisResponse.status
      )
    } else {
      const diagnosisResult = await diagnosisResponse.json()
      const result = diagnosisResult?.diagnosis

      if (
        result &&
        typeof result === 'object' &&
        result.simulated === false &&
        result.summary &&
        result.likelyFault &&
        ['Low', 'Medium', 'High'].includes(result.complexity)
      ) {
        diagnosis = {
          summary: String(result.summary),
          category: input.category,
          likelyFault: String(result.likelyFault),
          alternativeCauses: stringArray(result.alternativeCauses),
          diagnosticSteps: stringArray(result.diagnosticSteps),
          safetyPrecautions: stringArray(result.safetyPrecautions),
          complexity: result.complexity,
          confidence: numberInRange(result.confidence, 50),
          questions: stringArray(result.questions),
          recommendation: {
            skills: stringArray(result.recommendation?.skills),
            tools: stringArray(result.recommendation?.tools),
            parts: stringArray(result.recommendation?.parts)
          },
          firstTimeFix: {
            probability: numberInRange(
              result.firstTimeFix?.probability,
              50
            ),
            simulated: true
          },
          simulated: false
        }

        requestStatus = 'Diagnosed'
      }
    }
  } catch (error) {
    console.warn(
      'AI diagnosis unavailable or timed out. Continuing without AI diagnosis.',
      error instanceof Error ? error.message : error
    )
  } finally {
    clearTimeout(diagnosisTimeout)
  }

  const estimate = estimateRepairCost(
    input.category,
    input.description
  )

  const { data, error } = await supabase
    .from('service_requests_v2')
    .insert({
      id: requestId,
      customer_id: input.customerId,
      customer_name: input.customer,
      customer_email: input.email,
      category: input.category,
      description: input.description,
      customer_address: input.customerAddress,
      customer_latitude: input.customerLatitude,
      customer_longitude: input.customerLongitude,
      photo_path: photoPath,
      status: requestStatus,
      diagnosis,
      estimated_cost_min:
        estimate?.estimatedCostMin ?? null,
      estimated_cost_max:
        estimate?.estimatedCostMax ?? null,
      estimated_parts_cost: estimate
        ? (estimate.partsMin + estimate.partsMax) / 2
        : null,
      estimated_labour_cost: estimate
        ? (estimate.labourMin + estimate.labourMax) / 2
        : null,
      cost_estimation_method: estimate?.method ?? null,
      payment_status: 'unpaid'
    })
    .select('*')
    .single()

  if (error) {
    if (photoPath) {
      await supabase.storage
        .from('repair-photos')
        .remove([photoPath])
    }

    throw error
  }

  return mapRequest(data)
}

export async function updateRequest(
  request: ServiceRequest
): Promise<ServiceRequest> {
  const { data, error } = await supabase
    .from('service_requests_v2')
    .update({
      status: request.status,
      diagnosis: request.diagnosis,
      outcome: request.outcome || null,
      estimated_cost_min: request.estimatedCostMin,
      estimated_cost_max: request.estimatedCostMax,
      estimated_parts_cost: request.estimatedPartsCost,
      estimated_labour_cost: request.estimatedLabourCost,
      cost_estimation_method: request.costEstimationMethod,
      updated_at: new Date().toISOString()
    })
    .eq('id', request.id)
    .select('*')
    .single()

  if (error) throw error

  return mapRequest(data)
}

export async function setFinalBillAndComplete(
  id: string,
  amount: number
): Promise<ServiceRequest> {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(
      'Enter a valid final bill amount greater than zero.'
    )
  }

  const { data, error } = await supabase
    .from('service_requests_v2')
    .update({
      final_bill_amount: amount,
      status: 'Completed',
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .eq('status', 'In progress')
    .select('*')
    .single()

  if (error) throw error

  return mapRequest(data)
}

export async function recordDemoPayment(
  id: string,
  method: PaymentMethod,
  reference: string
): Promise<ServiceRequest> {
  const { data: paymentRecorded, error: paymentError } =
    await supabase.rpc('record_demo_payment', {
      p_request_id: id,
      p_method: method,
      p_reference: reference
    })

  if (paymentError) throw paymentError

  if (paymentRecorded !== true) {
    throw new Error(
      'Payment was not recorded. Check that this request is completed and still unpaid.'
    )
  }

  const { data, error } = await supabase
    .from('service_requests_v2')
    .select('*')
    .eq('id', id)
    .single()

  if (error) throw error

  return mapRequest(data)
}

export async function acceptServiceRequest(
  id: string
): Promise<boolean> {
  const { data, error } = await supabase.rpc(
    'accept_service_request',
    { p_request_id: id }
  )

  if (error) throw error

  return data === true
}

export async function declineServiceRequest(
  id: string
): Promise<boolean> {
  const { data, error } = await supabase.rpc(
    'decline_service_request',
    { p_request_id: id }
  )

  if (error) throw error

  return data === true
}

export async function loadTechnicians(): Promise<Technician[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id,full_name,email')
    .eq('role', 'technician')
    .eq('approval_status', 'approved')
    .order('full_name')

  if (error) throw error

  return (data || []).map((person: any) => ({
    id: person.id,
    name: person.full_name || 'Technician',
    email: person.email || '',
    skills: ['Service and repair'],
    availability: 'Available'
  }))
}

export async function loadPendingTechnicians() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id,full_name,email,requested_role,created_at')
    .eq('approval_status', 'pending')
    .eq('requested_role', 'technician')
    .order('created_at', { ascending: false })

  if (error) throw error

  return data || []
}

export async function approveTechnician(id: string) {
  const { error } = await supabase
    .from('profiles')
    .update({
      role: 'technician',
      approval_status: 'approved'
    })
    .eq('id', id)

  if (error) throw error
}

// ---------------- TECHNICIAN RATINGS ----------------

// Check whether a request already has a rating.
export async function loadRequestRating(
  requestId: string
): Promise<TechnicianRating | null> {
  const { data, error } = await supabase
    .from('technician_ratings')
    .select('*')
    .eq('request_id', requestId)
    .maybeSingle()

  if (error) throw error

  return data ? mapRating(data) : null
}

// Submit one rating for a completed service request.
export async function submitTechnicianRating(
  requestId: string,
  rating: number,
  review: string = ''
): Promise<TechnicianRating> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error('Please select a rating between 1 and 5 stars.')
  }

  const { data: authData, error: authError } =
    await supabase.auth.getUser()

  if (authError) throw authError

  const user = authData.user

  if (!user) {
    throw new Error('Please sign in before submitting a rating.')
  }

  const { data: request, error: requestError } = await supabase
    .from('service_requests_v2')
    .select('id,customer_id,assigned_technician_id,status')
    .eq('id', requestId)
    .eq('customer_id', user.id)
    .maybeSingle()

  if (requestError) throw requestError

  if (!request) {
    throw new Error('This service request could not be found.')
  }

  if (request.status !== 'Completed') {
    throw new Error('You can rate a technician only after job completion.')
  }

  if (!request.assigned_technician_id) {
    throw new Error('No technician is assigned to this request.')
  }

  const { data, error } = await supabase
    .from('technician_ratings')
    .insert({
      request_id: requestId,
      customer_id: user.id,
      technician_id: request.assigned_technician_id,
      rating,
      review: review.trim() || null
    })
    .select('*')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('You have already rated this completed job.')
    }

    throw error
  }

  return mapRating(data)
}

// Load ratings received by a particular technician.
export async function loadTechnicianRatings(
  technicianId: string
): Promise<TechnicianRating[]> {
  const { data, error } = await supabase
    .from('technician_ratings')
    .select('*')
    .eq('technician_id', technicianId)
    .order('created_at', { ascending: false })

  if (error) throw error

  return (data || []).map(mapRating)
}
