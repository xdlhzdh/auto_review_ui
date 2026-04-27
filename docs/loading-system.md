# Loading System Documentation

## Overview

A modern, beautiful loading system implemented for the auto review UI with the following optimizations:

### Key Improvements

1. **English-Only Interface**: All text and messages are now in English to match the website's language
2. **Company Blue Color Scheme**: Updated color palette using blue, indigo, and purple tones instead of green
3. **Enhanced Visual Effects**: Added decorative elements, light effects, and smooth transitions
4. **Simple and Clean Design**: Streamlined loading experience without complex progress calculations

## Components

### 1. LoadingSpinner (Main Loading Component)

**Usage**: Used for the main review page loading sequence

**Features**:
- 4-stage loading process: `diff` → `comments` → `processing` → `complete`
- Dynamic progress tracking (0-100%)
- Stage-specific icons and colors using Company blue theme
- Smooth animations with Framer Motion
- Enhanced visual effects with decorative elements
- Top decorative line and light effects
- Backdrop blur effect

**Props**:
```typescript
interface LoadingSpinnerProps {
  loadingStage: 'diff' | 'comments' | 'processing' | 'complete'
  progress?: number
}
```

**Example**:
```tsx
<LoadingSpinner 
  loadingStage="processing"
  progress={75}
/>
```

### 2. SimpleLoadingSpinner (Quick Loading Component)

**Usage**: Used for form submissions and quick operations

**Features**:
- Lightweight and fast
- Customizable message
- Company blue color scheme
- Enhanced progress indicator bar
- Improved visual styling
- Backdrop blur effect
- Consistent with design system

**Props**:
```typescript
interface SimpleLoadingSpinnerProps {
  message?: string // Default: "Loading..."
}
```

**Example**:
```tsx
<SimpleLoadingSpinner message="Submitting feedback..." />
```

### 3. InlineLoadingSpinner (Button Loading Component)

**Usage**: Used inside buttons or small UI elements

**Features**:
- Three sizes: sm, md, lg
- Customizable className
- Company blue color scheme
- Decorative light dots effect
- Size-specific visual features
- No backdrop

**Props**:
```typescript
interface InlineLoadingSpinnerProps {
  size?: "sm" | "md" | "lg"
  className?: string
}
```

**Example**:
```tsx
<InlineLoadingSpinner size="md" className="text-blue-500" />
```

### 4. SkeletonLoader (Code Diff Loading Component)

**Usage**: Used for code difference pages and Git diff displays

**Features**:
- Code diff structure simulation
- Side-by-side layout (original vs new code)
- Animated line-by-line loading effect
- Multiple file sections support
- Content-aware placeholders
- Realistic code simulation with random widths

**Props**:
```typescript
// No props required - standalone component
```

**Example**:
```tsx
<SkeletonLoader />
```

## Color Scheme

The loading components use Company's signature blue color palette:

- **Primary Blue**: `text-blue-600`, `bg-blue-50`, `border-blue-200`
- **Indigo**: `text-indigo-600`, `bg-indigo-50`, `border-indigo-200`
- **Purple**: `text-purple-600`, `bg-purple-50`, `border-purple-200`
- **Progress Bar**: Gradient from blue-600 → indigo-600 → purple-600

## Loading Stages

### Stage 1: Diff (5-25%)
- **Icon**: FileText
- **Message**: "Loading Diff Files - Fetching code changes..."
- **Color**: Blue

### Stage 2: Comments (25-45%)
- **Icon**: MessageCircle
- **Message**: "Loading Comments - Processing GPT review comments..."
- **Color**: Indigo

### Stage 3: Processing (45-95%)
- **Icon**: GitCommit
- **Message**: "Processing Data - Analyzing and matching code locations..."
- **Color**: Purple

### Stage 4: Complete (95-100%)
- **Icon**: CheckCircle
- **Message**: "Almost Ready - Finalizing page rendering..."
- **Color**: Blue

## Progress Calculation Logic

The progress calculation uses a simple, straightforward approach:

1. **API Request**: 10-30% (includes network time)
2. **Data Parsing**: 30-50% (JSON parsing and validation)  
3. **DOM Processing**: 50-80% (HTML parsing and rendering)
4. **Final Stage**: 80-100% (completion)

### Simple Loading Management

- **Stage-based Progress**: Each loading stage has a predefined progress range
- **Timeout Safety**: Simple timeout mechanism to ensure loading completes
- **Clean Transitions**: Smooth progression between stages

## Integration

### In Review Page

```tsx
// State management
const [isLoading, setIsLoading] = useState(true)
const [loadingStage, setLoadingStage] = useState<'diff' | 'comments' | 'processing' | 'complete'>('diff')
const [loadingProgress, setLoadingProgress] = useState(0)

// Render loading
{isLoading && (
  <LoadingSpinner 
    loadingStage={loadingStage} 
    progress={loadingProgress} 
  />
)}

// For submissions
{isSubmitting && (
  <SimpleLoadingSpinner message="Submitting feedback..." />
)}
```

## Preview

Visit `/loading-preview-new` to see a live demonstration of all loading components.

## Dependencies

- `framer-motion`: For smooth animations
- `lucide-react`: For icons
- `tailwindcss`: For styling
