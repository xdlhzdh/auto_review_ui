import DisableSSR from '@/components/DisableSSR';
import ReviewPageClient from './ReviewPageClient';

export default function ReviewPage() {
    return (
        <DisableSSR>
            <ReviewPageClient />
        </DisableSSR>
    );
}