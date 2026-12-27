export default function Undertaking({ formData, updateFormData, errors }) {
    const handleCheckboxChange = (field) => {
        updateFormData({
            [field]: !formData[field]
        });
    };

    return (
        <div>
            
            <div className="mb-6 rounded-xl bg-gray-50 p-4 sm:p-6">
                <h3 className="text-lg font-semibold mb-4 text-gray-800">Declaration of Understanding and Commitment</h3>
                
                <div className="space-y-4 text-gray-700 leading-relaxed text-sm">
                    <p>
                        I hereby declare that I have read, understood, and agree to abide by all the policies, guidelines, and regulations of the Student Activity Center (SAC) under the Student Achievement Ecosystem. I commit to actively participating in my selected achievement pathway, club, or activity, completing all assigned responsibilities and deliverables as prescribed, and maintaining proper documentation of my learning, progress, and achievements. I understand that all work submitted must be original, and I will adhere to the highest standards of ethics, safety, quality, discipline, punctuality, and professionalism while interacting with mentors, coordinators, peers, industry experts, and community members.
                    </p>
                    
                    <p>
                        By proceeding with registration, I accept full responsibility for my choices and actions. I understand that any changes to my registered pathway, club, or activity shall be subject to the policies and approval process of the Student Activity Center. I acknowledge that my achievements will be evaluated based on competency development, innovation, creativity, quality of work, relevance, impact, collaboration, leadership, and successful completion of the expected outcomes. I further understand that failure to participate responsibly, maintain academic integrity, or comply with SAC policies may result in withdrawal of recognition, loss of achievement credits, or disciplinary action as per the university regulations.
                    </p>

                    <p className="font-semibold text-gray-800">
                        I pledge to uphold the values of the Student Achievement Ecosystem by continuously learning, collaborating, innovating, leading with integrity, and contributing meaningfully to the university and society.
                    </p>
                </div>
            </div>

            <div id="field-agreedToTerms">
                <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-[:checked]:border-brand has-[:checked]:bg-brand-soft ${errors.agreedToTerms ? "border-red-500" : "border-gray-200 hover:border-gray-300"}`}>
                    <input
                        type="checkbox"
                        id="input-agreedToTerms"
                        checked={formData.agreedToTerms || false}
                        onChange={() => handleCheckboxChange('agreedToTerms')}
                        aria-invalid={errors.agreedToTerms ? true : undefined}
                        aria-describedby={errors.agreedToTerms ? "input-agreedToTerms-error" : undefined}
                        className="mt-0.5 h-5 w-5 shrink-0"
                    />
                    <span className="text-sm leading-relaxed text-gray-700">
                        <span className="font-semibold">I agree to all the terms, conditions, rules, and project commitments</span> mentioned above 
                        and understand that violation of any terms may result in penalties or termination from the SAC program. I commit to completing 
                        my selected projects with originality and dedication within the specified timeline.
                    </span>
                </label>
                {errors.agreedToTerms && <p id="input-agreedToTerms-error" role="alert" className="mt-1.5 text-xs font-medium text-red-600">{errors.agreedToTerms}</p>}
            </div>
            <p className="mt-4 text-sm text-gray-500">
                By clicking &ldquo;Next,&rdquo; I confirm my acceptance of this undertaking and my commitment to the KL University Student Activity Center.
            </p>
        </div>
    );
}
