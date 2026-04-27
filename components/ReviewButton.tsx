'use client'

import ReactDOM from 'react-dom'

interface ReviewButtonProps {
    container: HTMLElement
    onClickAction: () => void
}

export function ReviewButton({ container, onClickAction }: ReviewButtonProps) {
    const buttonElement = (
        <button
            className="hunk-comment-button relative mx-0 my-1 px-1 py-0 bg-cyan-500 text-white rounded-md"
            onClick={onClickAction}
        >
            Review
        </button>
    )

    return ReactDOM.createPortal(buttonElement, container)
}
