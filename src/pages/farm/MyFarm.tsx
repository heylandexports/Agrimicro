import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MapPin, Save, Sprout, Wallet } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { Button, InfoNote, LoadingBlock, PageHeader, Progress, SectionCard, Select, TextInput } from '../../components/ui'
import { ChipMultiSelect, FormGrid, MapLink, PhotoInput } from '../../components/common'
import { ALL_CROPS, DISTRICTS, FARMER_CATEGORIES, FARMING_METHODS, IRRIGATION_TYPES, LAND_OWNERSHIP, STATES } from '../../data/geo'
import { PRODUCT_CATEGORIES, type FarmerProfile } from '../../types'

export function MyFarm() {
  const { profile, user, saveProfile, toast, refreshProfile } = useApp()
  const [params] = useSearchParams()
  const welcome = params.get('welcome') === '1'

  const [form, setForm] = useState<FarmerProfile | null>(profile)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setForm(profile)
  }, [profile])

  if (!form) {
    return (
      <>
        <PageHeader title="My Farm" subtitle="Loading your farm profile…" />
        <LoadingBlock label="Loading your farm…" />
      </>
    )
  }

  const set = <K extends keyof FarmerProfile>(key: K, value: FarmerProfile[K]) => {
    setForm((current) => (current ? { ...current, [key]: value } : current))
  }

  const setLocation = (patch: Partial<FarmerProfile['farmLocation']>) => {
    setForm((current) =>
      current ? { ...current, farmLocation: { ...current.farmLocation, ...patch } } : current,
    )
  }

  const districts = DISTRICTS[form.farmLocation.state] ?? []

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!form.fullName.trim()) {
      setError('Your name cannot be empty.')
      return
    }
    if (!form.farmLocation.village.trim() || !form.farmLocation.district) {
      setError('Village and district are needed for weather, demand and pickup coordination.')
      return
    }
    setBusy(true)
    try {
      await saveProfile({
        fullName: form.fullName.trim(),
        photoURL: form.photoURL,
        farmName: form.farmName.trim(),
        farmLocation: form.farmLocation,
        farmSizeAcres: form.farmSizeAcres,
        landOwnership: form.landOwnership,
        mainCrops: form.mainCrops,
        irrigationType: form.irrigationType,
        farmingMethod: form.farmingMethod,
        preferredCategories: form.preferredCategories,
        annualIncomeInr: form.annualIncomeInr,
        farmerCategory: form.farmerCategory,
        bankDetails: form.bankDetails,
      })
      toast('Farm profile saved.')
      await refreshProfile()
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not save your farm profile.'
      setError(message)
      toast(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="My Farm"
        subtitle="Your details drive weather, price, demand and scheme matches."
        badge={<span className="badge badge-green">{form.profileCompletion}% complete</span>}
      />

      {welcome ? (
        <div style={{ marginBottom: '1rem' }}>
          <InfoNote tone="success" title="Account created">
            Your farmer ID is <strong>{form.farmerId}</strong>. Add your farm details below — you can skip any field and
            come back later.
          </InfoNote>
        </div>
      ) : null}

      <form onSubmit={save} style={{ display: 'grid', gap: '1rem' }}>
        <SectionCard
          title="Farmer and farm identity"
          description="Shown on listings and batch pages. Never your address or bank details."
          icon={<Sprout size={18} aria-hidden />}
        >
          <div style={{ display: 'grid', gap: '1rem' }}>
            <PhotoInput
              photoURL={form.photoURL}
              name={form.fullName}
              onChange={(url) => set('photoURL', url)}
            />
            <FormGrid>
              <TextInput
                label="Farmer name"
                value={form.fullName}
                onChange={(event) => set('fullName', event.target.value)}
                required
              />
              <TextInput
                label="Farm name"
                value={form.farmName}
                onChange={(event) => set('farmName', event.target.value)}
                placeholder="e.g. Thanjai Green Farm"
                hint="Optional — a name buyers will recognise."
              />
              <TextInput label="Farmer ID" value={form.farmerId} readOnly hint="Issued at registration and never editable." />
              <TextInput
                label="Registered mobile"
                value={user?.mobile ?? ''}
                readOnly
                hint="Change this in Settings → contact information."
              />
            </FormGrid>
            <Progress value={form.profileCompletion} label="Profile completion" />
          </div>
        </SectionCard>

        <SectionCard title="Farm location" description="Used for forecasts, demand and pickup." icon={<MapPin size={18} aria-hidden />}>
          <FormGrid columns={3}>
            <Select
              label="State"
              value={form.farmLocation.state}
              onChange={(event) => setLocation({ state: event.target.value, district: '' })}
              options={STATES}
              required
            />
            <Select
              label="District"
              value={form.farmLocation.district}
              onChange={(event) => setLocation({ district: event.target.value })}
              options={districts}
              placeholder={districts.length ? 'Select district' : 'Select a state first'}
              required
            />
            <TextInput
              label="Village / town"
              value={form.farmLocation.village}
              onChange={(event) => setLocation({ village: event.target.value })}
              required
            />
            <TextInput
              label="Pincode"
              value={form.farmLocation.pincode ?? ''}
              onChange={(event) => setLocation({ pincode: event.target.value })}
              inputMode="numeric"
              placeholder="613 204"
            />
            <TextInput
              label="Latitude (optional)"
              value={form.farmLocation.latitude ?? ''}
              onChange={(event) =>
                setLocation({ latitude: event.target.value === '' ? undefined : Number(event.target.value) })
              }
              inputMode="decimal"
              hint="Leave blank to resolve from the village name."
            />
            <TextInput
              label="Longitude (optional)"
              value={form.farmLocation.longitude ?? ''}
              onChange={(event) =>
                setLocation({ longitude: event.target.value === '' ? undefined : Number(event.target.value) })
              }
              inputMode="decimal"
              placeholder="e.g. 79.1378"
            />
          </FormGrid>
          <div style={{ marginTop: '0.75rem' }}>
            <MapLink
              query={[form.farmLocation.village, form.farmLocation.district, form.farmLocation.state]
                .filter(Boolean)
                .join(', ')}
              label="Preview farm location in Maps"
            />
          </div>
        </SectionCard>

        <SectionCard title="Land and cultivation">
          <FormGrid>
            <TextInput
              label="Farm size (acres)"
              type="number"
              min={0}
              step="0.1"
              value={form.farmSizeAcres ?? ''}
              onChange={(event) => set('farmSizeAcres', event.target.value === '' ? null : Number(event.target.value))}
              hint="Used for scheme eligibility rules."
            />
            <Select
              label="Land ownership (voluntary)"
              value={form.landOwnership}
              onChange={(event) => set('landOwnership', event.target.value as FarmerProfile['landOwnership'])}
              options={LAND_OWNERSHIP}
              placeholder="Prefer not to say"
            />
            <Select
              label="Irrigation type"
              value={form.irrigationType}
              onChange={(event) => set('irrigationType', event.target.value as FarmerProfile['irrigationType'])}
              options={IRRIGATION_TYPES}
              placeholder="Select irrigation"
            />
            <Select
              label="Farming method"
              value={form.farmingMethod}
              onChange={(event) => set('farmingMethod', event.target.value as FarmerProfile['farmingMethod'])}
              options={FARMING_METHODS}
              placeholder="Select method"
            />
            <Select
              label="Farmer category"
              value={form.farmerCategory}
              onChange={(event) => set('farmerCategory', event.target.value as FarmerProfile['farmerCategory'])}
              options={FARMER_CATEGORIES}
              placeholder="Select category"
              hint="Some schemes pay more for small farmers."
            />
            <TextInput
              label="Annual income (₹, optional)"
              type="number"
              min={0}
              value={form.annualIncomeInr ?? ''}
              onChange={(event) => set('annualIncomeInr', event.target.value === '' ? null : Number(event.target.value))}
              hint="Only for income-capped schemes."
            />
          </FormGrid>

          <div style={{ display: 'grid', gap: '0.9rem', marginTop: '0.9rem' }}>
            <ChipMultiSelect
              label="Main crops cultivated"
              options={ALL_CROPS}
              selected={form.mainCrops}
              onChange={(next) => set('mainCrops', next)}
              hint="These crops drive demand and scheme matches."
            />
            <ChipMultiSelect
              label="Preferred selling categories"
              options={PRODUCT_CATEGORIES}
              selected={form.preferredCategories}
              onChange={(next) => set('preferredCategories', next as FarmerProfile['preferredCategories'])}
            />
          </div>
        </SectionCard>

        <SectionCard
          title="Payout details (optional)"
          description="Only needed if you get a payment here. Never shown publicly."
          icon={<Wallet size={18} aria-hidden />}
        >
          <FormGrid columns={3}>
            <TextInput
              label="Account holder"
              value={form.bankDetails?.accountHolder ?? ''}
              onChange={(event) =>
                set('bankDetails', {
                  accountHolder: event.target.value,
                  accountNumberLast4: form.bankDetails?.accountNumberLast4 ?? '',
                  ifsc: form.bankDetails?.ifsc ?? '',
                })
              }
            />
            <TextInput
              label="Account number (last 4 digits)"
              value={form.bankDetails?.accountNumberLast4 ?? ''}
              onChange={(event) =>
                set('bankDetails', {
                  accountHolder: form.bankDetails?.accountHolder ?? '',
                  accountNumberLast4: event.target.value,
                  ifsc: form.bankDetails?.ifsc ?? '',
                })
              }
              maxLength={4}
              inputMode="numeric"
              hint="Only the last four digits are stored."
            />
            <TextInput
              label="IFSC"
              value={form.bankDetails?.ifsc ?? ''}
              onChange={(event) =>
                set('bankDetails', {
                  accountHolder: form.bankDetails?.accountHolder ?? '',
                  accountNumberLast4: form.bankDetails?.accountNumberLast4 ?? '',
                  ifsc: event.target.value.toUpperCase(),
                })
              }
              placeholder="HDFC0001234"
            />
          </FormGrid>
          <p className="hint" style={{ marginTop: 6 }}>
            Full account numbers are never collected. Payouts use your registered account.
          </p>
        </SectionCard>

        {error ? (
          <p role="alert" style={{ margin: 0, color: '#9a201c', fontWeight: 600 }}>
            {error}
          </p>
        ) : null}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Button type="submit" loading={busy} icon={<Save size={17} aria-hidden />}>
            Save farm profile
          </Button>
          <Button type="button" variant="outline" onClick={() => setForm(profile)} disabled={busy}>
            Discard changes
          </Button>
        </div>
      </form>
    </>
  )
}
