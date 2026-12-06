import { useId, useRef } from 'react';
import { Link } from 'react-router-dom';

interface SignupChooserProps {
    triggerClassName: string;
}

export default function SignupChooser({ triggerClassName }: SignupChooserProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const close = () => dialogRef.current?.close();

    return (
        <>
            <button type="button" aria-haspopup="dialog" className={`whitespace-nowrap ${triggerClassName}`} onClick={() => dialogRef.current?.showModal()}>
                Sign up
            </button>
            <dialog
                ref={dialogRef}
                aria-labelledby={titleId}
                className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-gray-200 bg-white p-0 text-left text-[#06202E] shadow-xl backdrop:bg-[#06202E]/40"
                onClick={(event) => {
                    if (event.target === event.currentTarget) close();
                }}
            >
                <div className="p-5 sm:p-6">
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <h2 id={titleId} className="text-lg font-semibold">Choose an account type</h2>
                        <button type="button" onClick={close} className="rounded-md px-2 py-1 text-sm text-gray-600 hover:bg-gray-100">
                            Close
                        </button>
                    </div>
                    <div className="space-y-2">
                        <Link to="/onboardingPatient" onClick={close} className="block rounded-lg border border-gray-200 p-3 hover:border-[#06202E] hover:bg-gray-50">
                            <span className="block font-semibold">User</span>
                            <span className="block text-sm text-gray-600">Find and book diagnostic services.</span>
                        </Link>
                        <Link to="/providers/signup" onClick={close} className="block rounded-lg border border-gray-200 p-3 hover:border-[#06202E] hover:bg-gray-50">
                            <span className="block font-semibold">Provider</span>
                            <span className="block text-sm text-gray-600">Register a diagnostic facility.</span>
                        </Link>
                    </div>
                </div>
            </dialog>
        </>
    );
}
