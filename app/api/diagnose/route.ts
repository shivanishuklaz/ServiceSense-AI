
import { GoogleGenAI } from '@google/genai'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
})

const sleep = (ms: number) =>
  new Promise(resolve => setTimeout(resolve, ms))

function getErrorStatus(error: unknown): number {
  if (typeof error !== 'object' || error === null) return 0

  const value = error as {
    status?: unknown
    code?: unknown
    response?: { status?: unknown }
  }

  return Number(
    value.status ||
    value.code ||
    value.response?.status ||
    0
  )
}

async function generateWithRetry(
  prompt: string,
  image?: { mimeType: string; data: string }
) {
  const maxAttempts = 2

  const parts: Array<Record<string, unknown>> = [
    { text: prompt }
  ]

  if (image) {
    parts.push({
      inlineData: {
        mimeType: image.mimeType,
        data: image.data
      }
    })
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: [
          {
            role: 'user',
            parts
          }
        ],
        config: {
          responseMimeType: 'application/json'
        }
      })
    } catch (error) {
      const status = getErrorStatus(error)
      const message =
        error instanceof Error ? error.message : String(error)

      console.error('Gemini API request failed:', {
        status,
        message,
        attempt
      })

      if (status === 429 || status === 404) {
        throw error
      }

      if (status === 503 && attempt < maxAttempts) {
        console.log('Gemini is temporarily overloaded. Retrying once...')
        await sleep(1000)
        continue
      }

      throw error
    }
  }

  throw new Error('Gemini diagnosis could not be generated.')
}

export async function POST(request: Request) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'Gemini API key is not configured.' },
        { status: 500 }
      )
    }

    const body = await request.json()

    const category = String(body.category || '').trim()
    const description = String(body.description || '').trim()

    const imageBase64 = String(body.imageBase64 || '').trim()
    const imageMimeType = String(body.imageMimeType || '').trim()

    if (!category || !description) {
      return NextResponse.json(
        { error: 'Category and description are required.' },
        { status: 400 }
      )
    }

    let image:
      | { mimeType: string; data: string }
      | undefined

    if (imageBase64) {
      const allowedMimeTypes = [
        'image/jpeg',
        'image/png',
        'image/webp'
      ]

      if (!allowedMimeTypes.includes(imageMimeType)) {
        return NextResponse.json(
          { error: 'Only JPEG, PNG and WEBP images are supported.' },
          { status: 400 }
        )
      }

      const cleanBase64 = imageBase64.replace(
        /^data:image\/[a-zA-Z0-9.+-]+;base64,/,
        ''
      )

      const imageBuffer = Buffer.from(cleanBase64, 'base64')

      if (
        imageBuffer.length === 0 ||
        imageBuffer.length > 5 * 1024 * 1024
      ) {
        return NextResponse.json(
          { error: 'Image must be smaller than 5 MB.' },
          { status: 400 }
        )
      }

      image = {
        mimeType: imageMimeType,
        data: cleanBase64
      }
    }

    const prompt = `
You are an AI diagnostic assistant for a home repair service platform.

Analyze the customer's repair problem carefully.

Category: ${category}
Customer description: ${description}

${image
  ? 'The customer has also provided an appliance photograph. Analyze visible details carefully and use the photograph together with the written description.'
  : 'No photograph was provided. Base your diagnosis only on the written description.'}

Return ONLY valid JSON using this exact structure:
{
  "summary": "Clear explanation of the reported problem",
  "likelyFault": "Most likely possible fault",
  "alternativeCauses": [
    "Other possible cause 1",
    "Other possible cause 2"
  ],
  "complexity": "Low, Medium, or High",
  "confidence": 50,
  "diagnosticSteps": [
    "First inspection or diagnostic step",
    "Second diagnostic step"
  ],
  "questions": [
    "Relevant follow-up question for the customer"
  ],
  "recommendation": {
    "skills": ["Required technician skills"],
    "tools": ["Likely required tools"],
    "parts": ["Potential replacement parts"]
  },
  "safetyPrecautions": [
    "Important safety precaution"
  ],
  "firstTimeFix": {
    "probability": 50
  }
}

Rules:
- Treat this as a preliminary diagnosis, not a confirmed fault.
- Base the diagnosis on the actual description and visible image evidence.
- Do not invent symptoms or claim that a component has been tested.
- Never claim that an internal fault is confirmed from an external photograph.
- If the image is unclear or does not show the appliance, mention this limitation.
- Include realistic alternative causes.
- Give practical diagnostic steps in a sensible order.
- Mention only relevant technician skills, tools and potential parts.
- Include safety precautions relevant to this repair.
- If information is insufficient, include useful follow-up questions.
- Confidence and first-time-fix probability are estimates, not verified statistics.
- Use only Low, Medium, or High for complexity.
- Do not recommend replacing parts without proper inspection.
- Keep all recommendations relevant to the selected repair category.
`

    const response = await generateWithRetry(prompt, image)
    const responseText = response.text

    if (!responseText) {
      throw new Error('Gemini returned an empty response.')
    }

    const result = JSON.parse(responseText)

    const toStringArray = (value: unknown): string[] =>
      Array.isArray(value)
        ? value.map(item => String(item)).filter(Boolean)
        : []

    const diagnosis = {
      summary: String(
        result.summary || 'Preliminary diagnosis unavailable.'
      ),
      category,
      likelyFault: String(
        result.likelyFault || 'Further inspection required.'
      ),
      alternativeCauses: toStringArray(result.alternativeCauses),
      complexity: ['Low', 'Medium', 'High'].includes(result.complexity)
        ? result.complexity
        : 'Medium',
      confidence: Math.max(
        0,
        Math.min(100, Number(result.confidence) || 50)
      ),
      diagnosticSteps: toStringArray(result.diagnosticSteps),
      questions: toStringArray(result.questions),
      recommendation: {
        skills: toStringArray(result.recommendation?.skills),
        tools: toStringArray(result.recommendation?.tools),
        parts: toStringArray(result.recommendation?.parts)
      },
      safetyPrecautions: toStringArray(result.safetyPrecautions),
      firstTimeFix: {
        probability: Math.max(
          0,
          Math.min(
            100,
            Number(result.firstTimeFix?.probability) || 50
          )
        ),
        simulated: true as const
      },
      simulated: false as const
    }

    return NextResponse.json({ diagnosis })

  } catch (error) {
    const status = getErrorStatus(error)
    const message =
      error instanceof Error ? error.message : String(error)

    console.error('Gemini diagnosis error:', {
      status,
      message
    })

    if (status === 429) {
      return NextResponse.json(
        { error: 'Gemini API quota or rate limit reached.' },
        { status: 429 }
      )
    }

    if (status === 404) {
      return NextResponse.json(
        { error: 'Gemini model was not found. Check the model API identifier.' },
        { status: 502 }
      )
    }

    if (status === 503) {
      return NextResponse.json(
        { error: 'Gemini is temporarily overloaded. Please try again later.' },
        { status: 503 }
      )
    }

    return NextResponse.json(
      { error: 'AI diagnosis is currently unavailable.' },
      { status: 500 }
    )
  }
}
