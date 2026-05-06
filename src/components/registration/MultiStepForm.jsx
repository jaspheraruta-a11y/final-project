import { useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useNavigate } from "react-router-dom"
import {
  UserRound,
  MapPin,
  ShieldCheck,
  LockKeyhole,
  ClipboardCheck,
  Mail,
  Phone,
  Calendar,
  Hash,
  Building2,
  Check,
  Heart,
  Flag,
  Home,
  Map,
  Building,
  Clock3,
  CreditCard,
  Camera,
} from "lucide-react"

import { useAuth } from "../../AuthContext.jsx"
import { notifyAdminsOfNewAccount, notifyAdminsOfVerificationSubmission } from "../../notificationHelpers.js"
import { supabase } from "../../supabase.js"

import InputField from "./InputField"
import SelectField from "./SelectField"
import FileUploadField from "./FileUploadField"
import PasswordField from "./PasswordField"
import PrivacyConsentSection from "./PrivacyConsentSection"
import ReviewSummary from "./ReviewSummary"
import Toast from "./Toast"

const MAX_FILE_SIZE = 5 * 1024 * 1024
const ACCEPTED_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/heic",
  "image/heif",
]

const requiredFile = z
  .any()
  .refine((files) => files && files.length > 0, "Proof of residency is required")
  .refine((files) => !files || files?.[0]?.size <= MAX_FILE_SIZE, "Max file size is 5MB")
  .refine(
    (files) => !files || ACCEPTED_TYPES.includes(files?.[0]?.type),
    "Accepted formats: PDF, JPG, JPEG, PNG, WEBP, HEIC, HEIF"
  )

const optionalFile = z
  .any()
  .optional()
  .refine((files) => !files || files?.[0]?.size <= MAX_FILE_SIZE, "Max file size is 5MB")
  .refine(
    (files) => !files || ACCEPTED_TYPES.includes(files?.[0]?.type),
    "Accepted formats: PDF, JPG, JPEG, PNG, WEBP, HEIC, HEIF"
  )

const registrationSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required"),
    middleName: z.string().trim().optional(),
    lastName: z.string().trim().min(1, "Last name is required"),
    suffix: z.string().trim().optional(),
    email: z.string().trim().email("Enter a valid email address"),
    mobileNumber: z
      .string()
      .trim()
      .regex(/^(09\d{9}|\+639\d{9})$/, "Use PH format 09XXXXXXXXX or +639XXXXXXXXX"),
    dateOfBirth: z.string().trim().min(1, "Date of birth is required"),
    sex: z.enum(["Male", "Female", "Prefer not to say"], { required_error: "Select sex" }),
    civilStatus: z.enum(["Single", "Married", "Widowed", "Separated", "Annulled"], {
      required_error: "Select civil status",
    }),
    citizenship: z.string().trim().min(1, "Citizenship is required"),
    houseStreetAddress: z.string().trim().min(5, "House / street address is required"),
    purokSitio: z.string().trim().optional(),
    barangay: z.string().trim().min(1, "Barangay is required"),
    cityMunicipality: z.string().trim().min(1, "City / municipality is required"),
    province: z.string().trim().min(1, "Province is required"),
    zipCode: z.string().trim().regex(/^\d{4}$/, "Use a 4-digit ZIP code"),
    lengthOfStay: z.string().trim().min(1, "Length of stay is required"),
    residentType: z.enum([
      "Permanent Resident",
      "Temporary Resident",
      "Renter",
      "Homeowner",
    ], { required_error: "Select resident type" }),
    validIdType: z.string().trim().min(1, "Valid ID type is required"),
    validIdNumber: z.string().trim().min(5, "Enter the ID number"),
    proofOfResidency: requiredFile,
    selfieWithId: optionalFile,
    householdNumber: z.string().trim().optional(),
    password: z
      .string()
      .min(8, "At least 8 characters")
      .regex(/[a-z]/, "Add a lowercase letter")
      .regex(/[A-Z]/, "Add an uppercase letter")
      .regex(/\d/, "Add a number")
      .regex(/[^A-Za-z0-9]/, "Add a special character"),
    confirmPassword: z.string().min(1, "Confirm your password"),
    agreeToTerms: z.literal(true, { errorMap: () => ({ message: "Required" }) }),
    acknowledgePrivacyPolicy: z.literal(true, { errorMap: () => ({ message: "Required" }) }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords must match",
    path: ["confirmPassword"],
  })

const defaultValues = {
  firstName: "",
  middleName: "",
  lastName: "",
  suffix: "",
  email: "",
  mobileNumber: "",
  dateOfBirth: "",
  sex: "",
  civilStatus: "",
  citizenship: "",
  houseStreetAddress: "",
  purokSitio: "",
  barangay: "",
  cityMunicipality: "",
  province: "",
  zipCode: "",
  lengthOfStay: "",
  residentType: "",
  validIdType: "",
  validIdNumber: "",
  proofOfResidency: undefined,
  selfieWithId: undefined,
  householdNumber: "",
  password: "",
  confirmPassword: "",
  agreeToTerms: false,
  acknowledgePrivacyPolicy: false,
}

const requiredForProgress = [
  "firstName",
  "lastName",
  "email",
  "mobileNumber",
  "dateOfBirth",
  "sex",
  "civilStatus",
  "citizenship",
  "houseStreetAddress",
  "barangay",
  "cityMunicipality",
  "province",
  "zipCode",
  "lengthOfStay",
  "residentType",
  "validIdType",
  "validIdNumber",
  "proofOfResidency",
  "password",
  "confirmPassword",
  "agreeToTerms",
  "acknowledgePrivacyPolicy",
]

function computeProgress(values = {}) {
  const total = requiredForProgress.length
  const done = requiredForProgress.reduce((count, field) => {
    const value = values[field]
    if (field === "proofOfResidency") return count + (value && value.length > 0 ? 1 : 0)
    if (field === "agreeToTerms" || field === "acknowledgePrivacyPolicy") return count + (value ? 1 : 0)
    return count + (value && String(value).trim().length ? 1 : 0)
  }, 0)

  const percent = Math.round((done / total) * 100)
  let label = "Keep going"
  if (percent >= 90) label = "Ready to submit"
  else if (percent >= 65) label = "Almost there"

  return { percent, label, complete: percent === 100 }
}

function buildRegistrationPayload({ userId, values, fullName, proofPath }) {
  return {
    id: userId,
    email: values.email,
    role: "user",
    status: "pending_verification",
    full_name: fullName,
    phone: values.mobileNumber,
    address: values.houseStreetAddress,
    barangay: values.barangay,
    city: values.cityMunicipality,
    province: values.province,
    zip_code: values.zipCode,
    civil_status: values.civilStatus,
    residency_proof_url: proofPath || null,
    resident_type: values.residentType,
    length_of_stay: values.lengthOfStay,
    valid_id_type: values.validIdType,
    valid_id_number: values.validIdNumber,
    household_number: values.householdNumber,
    date_of_birth: values.dateOfBirth,
    sex: values.sex,
    citizenship: values.citizenship,
    purok_sitio: values.purokSitio,
  }
}

function buildMinimalRegistrationPayload({ userId, values, fullName, proofPath }) {
  return {
    id: userId,
    email: values.email,
    role: "user",
    status: "pending_verification",
    full_name: fullName,
    phone: values.mobileNumber,
    address: values.houseStreetAddress,
    city: values.cityMunicipality,
    province: values.province,
    zip_code: values.zipCode,
    civil_status: values.civilStatus,
    residency_proof_url: proofPath || null,
  }
}

async function upsertRegistrationProfile({ userId, values, fullName, proofPath }) {
  const attemptUpsert = async (payload) =>
    supabase.from("users").upsert(payload, { onConflict: "id" }).select("id").single()

  let { error } = await attemptUpsert(
    buildRegistrationPayload({ userId, values, fullName, proofPath })
  )

  if (error && error.code === "42703") {
    const retry = await attemptUpsert(
      buildMinimalRegistrationPayload({ userId, values, fullName, proofPath })
    )
    error = retry.error
  }

  return { error }
}

function formatRegistrationError(err) {
  const message = err?.message?.trim()
  if (!message) return "Unable to submit right now."

  const lower = message.toLowerCase()
  if (lower.includes("user already registered")) {
    return "This email is already registered. Try signing in, or check your email for the confirmation link."
  }
  if (lower.includes("email address") && lower.includes("invalid")) {
    return "Use a real email address in a valid format, for example name@gmail.com."
  }
  if (lower.includes("email rate limit")) {
    return "Too many signup attempts were made. Please wait a bit, then try again."
  }
  if (lower.includes("redirect")) {
    return "Registration is blocked by the Supabase redirect URL settings. Add your app URL to Supabase Auth Redirect URLs."
  }

  return message
}

export default function MultiStepForm() {
  const { signUp, signOut } = useAuth()
  const navigate = useNavigate()
  const [toast, setToast] = useState(null)

  const {
    register,
    control,
    handleSubmit,
    watch,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registrationSchema),
    mode: "onChange",
    reValidateMode: "onChange",
    defaultValues,
    shouldUnregister: false,
  })

  const allValues = watch()
  const progress = useMemo(() => computeProgress(allValues), [allValues])
  const passwordValue = allValues?.password || ""

  const passwordStrength = useMemo(() => {
    const pwd = passwordValue || ""
    const checks = [/[a-z]/.test(pwd), /[A-Z]/.test(pwd), /\d/.test(pwd), /[^A-Za-z0-9]/.test(pwd)]
    const base = Math.min(pwd.length, 12) / 12 * 40
    const score = checks.filter(Boolean).length * 15
    const percent = Math.min(100, base + score)

    if (percent >= 70) return { percent, label: "Strong", color: "text-green-200", barColor: "bg-green-400" }
    if (percent >= 45) return { percent, label: "Moderate", color: "text-amber-200", barColor: "bg-amber-400" }
    if (pwd.length === 0) return null
    return { percent, label: "Weak", color: "text-red-200", barColor: "bg-red-400" }
  }, [passwordValue])

  const completeRegistration = async (message, shouldSignOut = false) => {
    if (shouldSignOut) {
      await signOut()
    }

    navigate("/login", {
      replace: true,
      state: { notice: message },
    })
  }

  const onSubmit = async (values) => {
    setToast(null)
    try {
      const fullName = [values.firstName, values.middleName, values.lastName, values.suffix]
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()

      const authResult = await signUp({
        email: values.email,
        password: values.password,
        fullName,
        phone: values.mobileNumber,
        address: values.houseStreetAddress,
        barangay: values.barangay,
        city: values.cityMunicipality,
        province: values.province,
        zipCode: values.zipCode,
        civilStatus: values.civilStatus,
        residentType: values.residentType,
        lengthOfStay: values.lengthOfStay,
        validIdType: values.validIdType,
        validIdNumber: values.validIdNumber,
        householdNumber: values.householdNumber,
        dateOfBirth: values.dateOfBirth,
        sex: values.sex,
        citizenship: values.citizenship,
        purokSitio: values.purokSitio,
      })

      const createdUser = authResult?.session?.user || authResult?.user
      if (createdUser && Array.isArray(createdUser.identities) && createdUser.identities.length === 0) {
        throw new Error("This email is already registered. Try signing in, or check your email for the confirmation link.")
      }

      const userId = createdUser?.id
      let proofPath = ""
      const provisioningIssues = []

      if (userId && authResult?.session && values.proofOfResidency?.[0]) {
        const file = values.proofOfResidency[0]
        const ext = file.name?.split(".").pop() || "bin"
        const path = `residency/${userId}-${Date.now()}.${ext}`

        const { error: uploadError } = await supabase.storage
          .from("residency-proofs")
          .upload(path, file, {
            cacheControl: "3600",
            upsert: true,
            contentType: file.type || "application/octet-stream",
          })

        if (uploadError) {
          provisioningIssues.push(`proof upload: ${uploadError.message}`)
        } else {
          proofPath = path

          const { data: authUserData } = await supabase.auth.getUser()
          const existingMetadata = authUserData?.user?.user_metadata || {}
          const { error: metadataError } = await supabase.auth.updateUser({
            data: {
              ...existingMetadata,
              residency_proof_url: path,
            },
          })

          if (metadataError) {
            provisioningIssues.push(`proof sync: ${metadataError.message}`)
          }
        }
      }

      if (userId && authResult?.session) {
        const { error: upsertError } = await upsertRegistrationProfile({
          userId,
          values,
          fullName,
          proofPath,
        })

        if (upsertError) {
          provisioningIssues.push(`profile sync: ${upsertError.message}`)
        } else {
          try {
            const { error: notifyError } = await notifyAdminsOfNewAccount({
              userId,
              email: values.email,
              fullName,
              provider: "email",
              status: "pending_verification",
            })

            if (notifyError) {
              provisioningIssues.push(`admin notification: ${notifyError.message}`)
            }
          } catch (notifyError) {
            provisioningIssues.push(`admin notification: ${notifyError.message}`)
          }

          if (proofPath) {
            try {
              const { error: proofNotifyError } = await notifyAdminsOfVerificationSubmission({
                userId,
                email: values.email,
                fullName,
                proofUploaded: true,
              })

              if (proofNotifyError) {
                provisioningIssues.push(`proof notification: ${proofNotifyError.message}`)
              }
            } catch (proofNotifyError) {
              provisioningIssues.push(`proof notification: ${proofNotifyError.message}`)
            }
          }
        }
      }

      const needsEmailConfirm = !authResult?.session
      const accountCreated = Boolean(createdUser?.id)

      if (accountCreated) {
        reset({ ...defaultValues, email: values.email, mobileNumber: values.mobileNumber })
      }

      if (provisioningIssues.length) {
        console.error("Registration provisioning completed with issues:", provisioningIssues)
        await completeRegistration(
          needsEmailConfirm
            ? "Your account was created. Check your email to confirm it, then sign in to finish your residency proof upload and profile sync."
            : "Your account was created, but some registration details are still syncing. Sign in with this email instead of registering again.",
          Boolean(authResult?.session)
        )
        return
      }

      await completeRegistration(
        needsEmailConfirm
          ? "Check your email to confirm your account. After confirming, sign in and upload your residency proof to finish registration."
          : "Registration submitted. You can sign in now; your account is pending barangay verification.",
        Boolean(authResult?.session)
      )
    } catch (err) {
      console.error("Registration submit failed:", err)
      setToast({ type: "error", message: formatRegistrationError(err) })
    }
  }

  const onInvalid = (errors) => {
    const firstField = Object.keys(errors || {})[0]
    if (firstField) {
      const el = document.querySelector(`[name="${firstField}"]`)
      if (el?.scrollIntoView) {
        el.scrollIntoView({ behavior: "smooth", block: "center" })
        el.focus?.({ preventScroll: true })
      }
      const message = errors[firstField]?.message || "Please fix the highlighted fields."
      setToast({ type: "error", message })
    } else {
      setToast({ type: "error", message: "Please fix the highlighted fields." })
    }
  }

  const handleReset = () => {
    reset(defaultValues)
    setToast(null)
  }

  return (
    <form
      className="card p-6 md:p-8 text-white space-y-6 relative overflow-hidden"
      onSubmit={handleSubmit(onSubmit, onInvalid)}
      noValidate
    >
      <div className="absolute -right-24 -top-24 h-48 w-48 rounded-full bg-red-500/10 blur-3xl" />
      <div className="absolute -left-16 bottom-0 h-32 w-32 rounded-full bg-white/5 blur-2xl" />

      <div className="relative z-10 space-y-3">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center">
            <ShieldCheck className="h-5 w-5 text-red-300" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-gray-400">Step-less registration</p>
            <h2 className="text-xl md:text-2xl font-semibold text-white">Fill once, submit when ready</h2>
            <p className="text-sm text-gray-400">All fields stay on one page; you can scroll and edit freely.</p>
          </div>
        </div>
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-white/5 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-red-500 via-pink-500 to-orange-400 transition-all duration-300"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-gray-400">
            <span>{progress.percent}% complete</span>
            <span>{progress.label}</span>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 relative z-10">
        <div className="lg:col-span-2 space-y-5">
          <Section
            icon={UserRound}
            title="Personal details"
            description="Tell us who you are."
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InputField label="First name" name="firstName" required register={register} error={errors.firstName} placeholder="e.g., Juan" icon={UserRound} />
              <InputField label="Middle name" name="middleName" register={register} error={errors.middleName} placeholder="Optional" icon={UserRound} />
              <InputField label="Last name" name="lastName" required register={register} error={errors.lastName} placeholder="e.g., Dela Cruz" icon={UserRound} />
              <InputField label="Suffix" name="suffix" register={register} error={errors.suffix} placeholder="Jr., III (optional)" icon={Hash} />
              <InputField label="Email" name="email" type="email" required register={register} error={errors.email} icon={Mail} placeholder="you@example.com" />
              <InputField label="Mobile number" name="mobileNumber" type="tel" required register={register} error={errors.mobileNumber} icon={Phone} placeholder="09XXXXXXXXX" />
              <InputField label="Date of birth" name="dateOfBirth" type="date" required register={register} error={errors.dateOfBirth} />
              <SelectField
                label="Sex"
                name="sex"
                required
                register={register}
                error={errors.sex}
                options={[
                  { value: "Male", label: "Male" },
                  { value: "Female", label: "Female" },
                  { value: "Prefer not to say", label: "Prefer not to say" },
                ]}
              />
              <SelectField
                label="Civil status"
                name="civilStatus"
                required
                register={register}
                error={errors.civilStatus}
                options={[
                  { value: "Single", label: "Single" },
                  { value: "Married", label: "Married" },
                  { value: "Widowed", label: "Widowed" },
                  { value: "Separated", label: "Separated" },
                  { value: "Annulled", label: "Legally annulled" },
                ]}
              />
              <InputField label="Citizenship" name="citizenship" required register={register} error={errors.citizenship} placeholder="e.g., Filipino" icon={Flag} />
            </div>
          </Section>

          <Section
            icon={MapPin}
            title="Address"
            description="Where you currently live."
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InputField
                label="House / Street address"
                name="houseStreetAddress"
                required
                register={register}
                error={errors.houseStreetAddress}
                placeholder="Blk 1 Lot 2, Sampaguita St."
                icon={Home}
              />
              <InputField label="Purok / Sitio" name="purokSitio" register={register} error={errors.purokSitio} placeholder="Optional" icon={MapPin} />
              <InputField label="Barangay" name="barangay" required register={register} error={errors.barangay} icon={Map} />
              <InputField label="City / Municipality" name="cityMunicipality" required register={register} error={errors.cityMunicipality} icon={Building2} />
              <InputField label="Province" name="province" required register={register} error={errors.province} icon={Building} />
              <InputField label="ZIP code" name="zipCode" inputMode="numeric" maxLength={4} required register={register} error={errors.zipCode} placeholder="4-digit" icon={Hash} />
              <SelectField
                label="Length of stay"
                name="lengthOfStay"
                required
                register={register}
                error={errors.lengthOfStay}
                options={[
                  { value: "< 6 months", label: "Less than 6 months" },
                  { value: "6-12 months", label: "6-12 months" },
                  { value: "1-3 years", label: "1-3 years" },
                  { value: "3-5 years", label: "3-5 years" },
                  { value: "5+ years", label: "More than 5 years" },
                ]}
              />
            </div>
          </Section>

          <Section
            icon={ShieldCheck}
            title="Verification"
            description="Proof you reside in this barangay."
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SelectField
                label="Resident type"
                name="residentType"
                required
                register={register}
                error={errors.residentType}
                options={[
                  { value: "Permanent Resident", label: "Permanent Resident" },
                  { value: "Temporary Resident", label: "Temporary Resident" },
                  { value: "Renter", label: "Renter" },
                  { value: "Homeowner", label: "Homeowner" },
                ]}
              />
              <SelectField
                label="Valid ID type"
                name="validIdType"
                required
                register={register}
                error={errors.validIdType}
                options={[
                  { value: "PhilSys ID", label: "PhilSys (National ID)" },
                  { value: "Driver's License", label: "Driver's License" },
                  { value: "Passport", label: "Passport" },
                  { value: "Voter's ID", label: "Voter's ID" },
                  { value: "Postal ID", label: "Postal ID" },
                  { value: "Barangay ID", label: "Barangay ID" },
                ]}
              />
              <InputField label="Valid ID number" name="validIdNumber" required register={register} error={errors.validIdNumber} placeholder="Enter the ID number" icon={CreditCard} />
              <InputField label="Household number" name="householdNumber" register={register} error={errors.householdNumber} placeholder="Optional" icon={Hash} />
            </div>
            <FileUploadField
              control={control}
              name="proofOfResidency"
              required
              error={errors.proofOfResidency}
              label="Proof of residency (required)"
              accept="application/pdf,image/png,image/jpeg,image/webp,image/heic,image/heif"
              helperText="Accepted formats: PDF, JPG, JPEG, PNG, WEBP, HEIC, HEIF. Max file size: 5MB."
              icon={ShieldCheck}
            />
            <FileUploadField
              control={control}
              name="selfieWithId"
              error={errors.selfieWithId}
              label="Selfie with ID (optional but speeds up verification)"
              optionalLabel="Optional"
              accept="application/pdf,image/png,image/jpeg,image/webp,image/heic,image/heif"
              icon={Camera}
            />
          </Section>

          <Section
            icon={LockKeyhole}
            title="Security"
            description="Create a strong account password."
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <PasswordField
                  label="Password"
                  name="password"
                  register={register}
                  error={errors.password}
                  strength={passwordStrength}
                  helperText="Use at least 8 characters with uppercase, lowercase, number, and special character."
                />
                <PasswordField
                  label="Confirm password"
                  name="confirmPassword"
                  register={register}
                  error={errors.confirmPassword}
                />
              </div>
              <div className="p-4 rounded-xl border border-white/10 bg-white/5 space-y-2 text-sm text-gray-200">
                <p className="text-white font-semibold">Password checklist</p>
                <ChecklistItem passed={/[a-z]/.test(passwordValue)} text="Contains a lowercase letter" />
                <ChecklistItem passed={/[A-Z]/.test(passwordValue)} text="Contains an uppercase letter" />
                <ChecklistItem passed={/\d/.test(passwordValue)} text="Contains a number" />
                <ChecklistItem passed={/[^A-Za-z0-9]/.test(passwordValue)} text="Contains a special character" />
                <ChecklistItem passed={(passwordValue || '').length >= 8} text="At least 8 characters" />
              </div>
            </div>
          </Section>

          <Section
            icon={ClipboardCheck}
            title="Consent"
            description="Agree to the barangay terms before submitting."
          >
            <PrivacyConsentSection register={register} errors={errors} />
          </Section>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-gray-300">
            <p className="text-white font-semibold mb-1">Quick tips</p>
            <ul className="list-disc list-inside space-y-1 text-gray-400">
              <li>Use an email you can access now for verification.</li>
              <li>Clear photos or PDFs help admins approve faster.</li>
              <li>You can revisit any field before submitting.</li>
            </ul>
          </div>
          <ReviewSummary data={getValues()} />
        </div>
      </div>

      <div className="relative z-10 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between pt-4 border-t border-white/5">
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <div className={`h-2 w-2 rounded-full ${progress.complete ? 'bg-green-400' : 'bg-amber-400'}`} />
          {progress.complete ? 'All required fields look good' : 'Fill the remaining required fields'}
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleReset}
            disabled={isSubmitting}
            className="btn-secondary flex-1 sm:flex-none"
          >
            Reset form
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary flex-1 sm:flex-none"
          >
            {isSubmitting ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Submitting...
              </span>
            ) : (
              "Submit registration"
            )}
          </button>
        </div>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </form>
  )
}

function Section({ icon: Icon, title, description, children }) {
  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-5">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-gray-200">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm text-white font-semibold">{title}</p>
          {description && <p className="text-xs text-gray-400 leading-relaxed">{description}</p>}
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  )
}

function ChecklistItem({ passed, text }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span
        className={`h-4 w-4 rounded-full border flex items-center justify-center text-[10px] ${
          passed
            ? 'border-green-400 bg-green-500/10 text-green-200'
            : 'border-white/15 bg-white/5 text-gray-400'
        }`}
      >
        <Check className="h-3 w-3" />
      </span>
      <span className={passed ? 'text-green-100' : 'text-gray-300'}>{text}</span>
    </div>
  )
}




