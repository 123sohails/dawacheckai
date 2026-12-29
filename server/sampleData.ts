export interface SampleMedicineSpec {
  name: string;
  strength: string;
  dosage: string;
  frequency: string;
  timing: string;
  duration: string;
  instructions: string;
  needsReview: boolean;
  reviewReason: string;
  suggestedTimes: string[];
  confidence: number;
}

export interface SamplePrescriptionSpec {
  id: string;
  title: string;
  subtitle: string;
  clinicName: string;
  doctorName: string;
  patientLabel: string;
  dateLabel: string;
  previewUrl: string;
  rawText: string;
  medicines: SampleMedicineSpec[];
}

export const SAMPLE_PRESCRIPTIONS: SamplePrescriptionSpec[] = [
  {
    id: 'sample-greenleaf-cardio',
    title: 'Greenleaf Clinic Daily Visit',
    subtitle: 'Synthetic sample · Blood pressure, cholesterol & sugar routine',
    clinicName: 'Greenleaf Clinic',
    doctorName: 'Dr. Eliza Reed, MD (Synthetic)',
    patientLabel: 'Synthetic Demo Patient',
    dateLabel: '26 October 2023',
    previewUrl: '/src/assets/images/sample_rx_general_1798209740931.jpg',
    rawText: [
      'GREENLEAF CLINIC — Rx# 784591',
      'PATIENT: SYNTHETIC DEMO PATIENT',
      '1. LISINOPRIL 10 MG TABLETS | SIG: Take one (1) tablet by mouth daily.',
      '2. ATORVASTATIN 20 MG TABLETS | SIG: Take one (1) tablet by mouth daily at bedtime.',
      '3. METFORMIN 500 MG ER TABLETS | SIG: Take one (1) tablet by mouth twice daily with meals.',
    ].join('\n'),
    medicines: [
      {
        name: 'Lisinopril',
        strength: '10 mg',
        dosage: '1 tablet',
        frequency: 'Once daily',
        timing: 'Morning',
        duration: '30 days (2 refills)',
        instructions: 'Take one tablet by mouth daily.',
        needsReview: false,
        reviewReason: '',
        suggestedTimes: ['08:00'],
        confidence: 0.96,
      },
      {
        name: 'Atorvastatin',
        strength: '20 mg',
        dosage: '1 tablet',
        frequency: 'Once daily',
        timing: 'At bedtime',
        duration: '60 days (3 refills)',
        instructions: 'Take one tablet by mouth daily at bedtime.',
        needsReview: false,
        reviewReason: '',
        suggestedTimes: ['21:30'],
        confidence: 0.95,
      },
      {
        name: 'Metformin ER',
        strength: '500 mg',
        dosage: '1 tablet',
        frequency: 'Twice daily',
        timing: 'With breakfast & dinner',
        duration: '90 days (5 refills)',
        instructions: 'Take one tablet by mouth twice daily with meals.',
        needsReview: false,
        reviewReason: '',
        suggestedTimes: ['08:30', '20:00'],
        confidence: 0.94,
      },
    ],
  },
  {
    id: 'sample-aurora-outpatient',
    title: 'Aurora Community Outpatient Sheet',
    subtitle: 'Synthetic sample · Includes an “as needed” timing flag for review',
    clinicName: 'Aurora Community Clinic',
    doctorName: 'Dr. Eleanor Vance, MD (Synthetic)',
    patientLabel: 'Synthetic Outpatient Sample',
    dateLabel: '26 October 2023',
    previewUrl: '/src/assets/images/sample_rx_evening_1798209743864.jpg',
    rawText: [
      'AURORA COMMUNITY CLINIC — OUTPATIENT PRESCRIPTION',
      '1. Amoxicillin 500mg — Take 1 capsule by mouth every 8 hours for 7 days (with food).',
      '2. Ibuprofen 600mg — Take 1 tablet every 6-8 hours as needed for pain. Max 4/day.',
      '3. Loratadine 10mg — Take 1 tablet daily for allergy symptoms.',
    ].join('\n'),
    medicines: [
      {
        name: 'Amoxicillin',
        strength: '500 mg',
        dosage: '1 capsule',
        frequency: 'Every 8 hours',
        timing: 'With food (3 times daily)',
        duration: '7 days',
        instructions: 'Take 1 capsule by mouth every 8 hours for 7 days (with food).',
        needsReview: false,
        reviewReason: '',
        suggestedTimes: ['07:00', '15:00', '23:00'],
        confidence: 0.92,
      },
      {
        name: 'Ibuprofen',
        strength: '600 mg',
        dosage: '1 tablet',
        frequency: '',
        timing: 'As needed for pain (verify exact schedule)',
        duration: 'Confirm with doctor',
        instructions: 'Take 1 tablet every 6–8 hours as needed for pain. Max 4/day.',
        needsReview: true,
        reviewReason: '“As needed” medicine has no fixed daily frequency — confirm before setting reminders.',
        suggestedTimes: [],
        confidence: 0.74,
      },
      {
        name: 'Loratadine',
        strength: '10 mg',
        dosage: '1 tablet',
        frequency: 'Once daily',
        timing: 'Morning or evening (confirm)',
        duration: '30 days (3 refills)',
        instructions: 'Take 1 tablet daily for allergy symptoms.',
        needsReview: true,
        reviewReason: 'Time of day is not specified on the prescription. Please pick a preferred time.',
        suggestedTimes: ['09:00'],
        confidence: 0.86,
      },
    ],
  },
];
