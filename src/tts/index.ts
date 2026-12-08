import { FishAudioProvider } from './fish-audio.ts'
import { EdgeTtsProvider } from './edge-tts.ts'
import { OpenAiCompatProvider } from './openai-compat.ts'
import { MacOsSayProvider } from './macos-say.ts'
import type { TtsProvider, TtsProviderId } from './types.ts'

export function createProviderRegistry(): Map<TtsProviderId, TtsProvider> {
  const providers: TtsProvider[] = [new FishAudioProvider(), new EdgeTtsProvider(), new OpenAiCompatProvider(), new MacOsSayProvider()]
  return new Map(providers.map(provider => [provider.id, provider]))
}

export function getProvider(registry: Map<TtsProviderId, TtsProvider>, id: TtsProviderId): TtsProvider {
  const provider = registry.get(id)
  if (!provider) throw new Error(`Unknown TTS provider: ${id}`)
  return provider
}
