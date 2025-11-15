import { useState } from "react";
import axios from "axios";
import ReactMarkdown from "react-markdown";
import { Shield, Search, AlertTriangle, CheckCircle2, Info, Lock, Globe, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

interface AnalysisResult {
  verdict: "genuine" | "spam" | "suspicious";
  trustScore: number;
  riskFactors: string[];
  explanation: string;
  details: {
    sslStatus: boolean;
    domainAge: string;
    reputation: string;
  };
}

const Index = () => {
  const [url, setUrl] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const validateUrl = (input: string): boolean => {
    try {
      const urlPattern = /^(https?:\/\/)?([\da-z\.-]+)\.([a-z\.]{2,6})([\/\w \.-]*)*\/?$/;
      return urlPattern.test(input);
    } catch {
      return false;
    }
  };

  const formatWebhookResponse = (rawText: string): string => {
    // Split the text into sections
    const lines = rawText.split('\n').filter(line => line.trim());
    let formattedText = '';
    
    // Process each line
    for (const line of lines) {
      const trimmedLine = line.trim();
      
      // Skip empty lines
      if (!trimmedLine) continue;
      
      // Handle disclaimer (make it stand out)
      if (trimmedLine.toLowerCase().includes('disclaimer:')) {
        formattedText += `> **⚠️ ${trimmedLine}**\n\n`;
        continue;
      }
      
      // Handle risk score (make it prominent)
      if (trimmedLine.toLowerCase().includes('risk of website being a scam:')) {
        const parts = trimmedLine.split(':');
        if (parts.length === 2) {
          formattedText += `## 🎯 Risk Assessment\n**${parts[0]}:** ${parts[1].trim()}\n\n`;
        }
        continue;
      }
      
      // Handle main section headers (lines ending with colon without bullet points)
      if (trimmedLine.match(/^[A-Z][^:]*:$/) && !trimmedLine.startsWith('-')) {
        formattedText += `\n### 📋 ${trimmedLine.replace(':', '')}\n\n`;
        continue;
      }
      
      // Handle bullet points (lines starting with -)
      if (trimmedLine.startsWith('-')) {
        const bulletContent = trimmedLine.substring(1).trim();
        formattedText += `  • ${bulletContent}\n`;
        continue;
      }
      
      // Handle regular paragraphs
      formattedText += `${trimmedLine}\n\n`;
    }
    
    return formattedText.trim();
  };

  const analyzeWebsite = async () => {
    if (!url.trim()) {
      toast.error("Please enter a website URL");
      return;
    }

    if (!validateUrl(url)) {
      toast.error("Please enter a valid URL (e.g., https://example.com)");
      return;
    }

    setIsAnalyzing(true);
    setResult(null); // Clear previous results

    
    
    try {
      const res = await axios.post(
        "https://vinmkn8n3.app.n8n.cloud/webhook/Website_name_for_spam_detection",
        { website: url }
      );

      // Process the actual response from webhook
      const webhookData = res.data;
      
      // Extract the output text from the webhook response
      let rawText = "";
      if (Array.isArray(webhookData) && webhookData[0]?.output) {
        rawText = webhookData[0].output;
      } else if (webhookData.output) {
        rawText = webhookData.output;
      } else if (webhookData.explanation) {
        rawText = webhookData.explanation;
      } else {
        rawText = JSON.stringify(webhookData, null, 2);
      }

      // If rawText is a JSON string, try to parse it and extract the actual content
      try {
        const parsed = JSON.parse(rawText);
        if (parsed["SPAM result Column"]) {
          rawText = parsed["SPAM result Column"];
        } else if (typeof parsed === 'object') {
          // Try to find the first string value in the object
          const firstStringValue = Object.values(parsed).find(val => typeof val === 'string');
          if (firstStringValue) {
            rawText = firstStringValue as string;
          }
        }
      } catch {
        // Not JSON, continue with rawText as is
      }

      // Format the response for better readability
      const formattedExplanation = formatWebhookResponse(rawText);

      // Extract risk score from the text (e.g., "Risk of website being a scam: 2")
      const riskMatch = rawText.match(/Risk of website being a scam:\s*(\d+)/i);
      const riskScore = riskMatch ? parseInt(riskMatch[1]) : 5;
      const trustScore = Math.max(0, 100 - (riskScore * 10));
      
      // Determine verdict based on risk score
      let verdict: "genuine" | "spam" | "suspicious" = "suspicious";
      if (riskScore <= 3) verdict = "genuine";
      else if (riskScore >= 7) verdict = "spam";
      
      // Extract risk factors from the text
      const riskFactors: string[] = [];
      
      // Look for common risk indicators in the text
      if (rawText.toLowerCase().includes('exaggerated discount')) {
        riskFactors.push('Exaggerated discounts detected');
      }
      if (rawText.toLowerCase().includes('non-delivery')) {
        riskFactors.push('Potential non-delivery concerns');
      }
      if (rawText.toLowerCase().includes('fake listing')) {
        riskFactors.push('Possible fake listings');
      }
      if (rawText.toLowerCase().includes('unusual') && rawText.toLowerCase().includes('practice')) {
        riskFactors.push('Unusual business practices');
      }
      if (rawText.toLowerCase().includes('no ssl') || rawText.toLowerCase().includes('without ssl')) {
        riskFactors.push('Missing or invalid SSL certificate');
      }
      if (rawText.toLowerCase().includes('new domain') || rawText.toLowerCase().includes('recently registered')) {
        riskFactors.push('Recently registered domain');
      }
      
      // Parse the webhook response and map it to our result structure
      const analysisResult: AnalysisResult = {
        verdict,
        trustScore,
        riskFactors,
        explanation: formattedExplanation,
        details: {
          sslStatus: rawText.toLowerCase().includes("ssl certificate") || rawText.toLowerCase().includes("https"),
          domainAge: rawText.match(/domain age[^.]*\.com/i)?.[0] || 
                     rawText.match(/older than \d+ months?/i)?.[0] || 
                     "Unknown",
          reputation: verdict === "genuine" ? "Good" : verdict === "spam" ? "Poor" : "Moderate"
        }
      };

      setResult(analysisResult);
      toast.success("Analysis complete!");
    } catch (error) {
      console.error("Error analyzing website:", error);
      toast.error("Failed to analyze website. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const getVerdictColor = (verdict: string) => {
    switch (verdict) {
      case "genuine":
        return "bg-success text-success-foreground";
      case "suspicious":
        return "bg-warning text-warning-foreground";
      case "spam":
        return "bg-danger text-danger-foreground";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-success";
    if (score >= 60) return "text-warning";
    return "text-danger";
  };

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-4 animate-fade-in">
          <div className="flex justify-center">
            <div className="p-4 bg-primary/10 rounded-2xl">
              <Shield className="w-12 h-12 text-primary" />
            </div>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">
            Spam Website Detector
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Protect yourself from malicious websites. Enter any URL to check for spam, phishing attempts, and security threats.
          </p>
        </div>

        {/* Main Tool Card */}
        <Card className="shadow-glow animate-fade-in">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Search className="w-5 h-5" />
              Check Website Safety
            </CardTitle>
            <CardDescription>
              Enter the full website URL including http:// or https://
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <Input
                type="url"
                placeholder="https://example.com"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && analyzeWebsite()}
                className="flex-1 h-12 text-lg"
                disabled={isAnalyzing}
              />
              <Button
                onClick={analyzeWebsite}
                disabled={isAnalyzing}
                className="h-12 px-8 gradient-primary hover:opacity-90 transition-opacity"
                size="lg"
              >
                {isAnalyzing ? (
                  <>
                    <div className="animate-spin mr-2 h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                    Spam analysis in progress...
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4 mr-2" />
                    Check Website
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Loading State */}
        {isAnalyzing && !result && (
          <Card className="shadow-glow animate-fade-in">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <div className="animate-spin h-5 w-5 border-2 border-primary border-t-transparent rounded-full" />
                Analyzing Website Security...
              </CardTitle>
              <CardDescription>
                Our AI is checking multiple security indicators
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="animate-pulse h-2 w-2 bg-primary rounded-full" />
                  <p className="text-sm text-muted-foreground">Checking SSL certificate...</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="animate-pulse h-2 w-2 bg-primary rounded-full animation-delay-200" />
                  <p className="text-sm text-muted-foreground">Analyzing domain reputation...</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="animate-pulse h-2 w-2 bg-primary rounded-full animation-delay-400" />
                  <p className="text-sm text-muted-foreground">Scanning for phishing indicators...</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="animate-pulse h-2 w-2 bg-primary rounded-full animation-delay-600" />
                  <p className="text-sm text-muted-foreground">Verifying domain age and history...</p>
                </div>
              </div>
              
              <div className="relative h-2 bg-muted rounded-full overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-r from-primary/50 via-primary to-primary/50 animate-shimmer" />
              </div>
            </CardContent>
          </Card>
        )}

        {/* Results Section */}
        {result && !isAnalyzing && (
          <Card className="shadow-glow animate-fade-in">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Info className="w-5 h-5" />
                Website Analysis Report
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Verdict and Score */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 bg-muted/50 rounded-lg">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Overall Verdict</p>
                  <Badge className={`${getVerdictColor(result.verdict)} text-sm px-3 py-1`}>
                    {result.verdict === "genuine" && <CheckCircle2 className="w-4 h-4 mr-1" />}
                    {result.verdict !== "genuine" && <AlertTriangle className="w-4 h-4 mr-1" />}
                    {result.verdict.toUpperCase()}
                  </Badge>
                </div>
                <div className="text-center">
                  <p className="text-sm text-muted-foreground mb-1">Trust Score</p>
                  <p className={`text-4xl font-bold ${getScoreColor(result.trustScore)}`}>
                    {result.trustScore}
                    <span className="text-xl">/100</span>
                  </p>
                </div>
              </div>

              {/* Explanation */}
              <div className="space-y-2">
                <h3 className="font-semibold flex items-center gap-2">
                  <Info className="w-4 h-4" />
                  Analysis Summary
                </h3>
                <div className="prose prose-sm max-w-none dark:prose-invert text-muted-foreground leading-relaxed bg-muted/30 p-4 rounded-lg">
                  <ReactMarkdown>{result.explanation}</ReactMarkdown>
                </div>
              </div>

              {/* Risk Factors */}
              {result.riskFactors.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-warning" />
                    Key Risk Factors
                  </h3>
                  <ul className="space-y-2">
                    {result.riskFactors.map((factor, index) => (
                      <li key={index} className="flex items-start gap-2 text-sm">
                        <span className="w-1.5 h-1.5 rounded-full bg-warning mt-1.5 flex-shrink-0" />
                        <span className="text-muted-foreground">{factor}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Technical Details */}
              <div className="space-y-3">
                <h3 className="font-semibold">Technical Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                    <Lock className={`w-5 h-5 ${result.details.sslStatus ? "text-success" : "text-danger"}`} />
                    <div>
                      <p className="text-xs text-muted-foreground">SSL Certificate</p>
                      <p className="text-sm font-medium">{result.details.sslStatus ? "Valid" : "Missing"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                    <Calendar className="w-5 h-5 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Domain Age</p>
                      <p className="text-sm font-medium">{result.details.domainAge}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                    <Globe className="w-5 h-5 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Reputation</p>
                      <p className="text-sm font-medium">{result.details.reputation}</p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Info Footer */}
        <div className="text-center text-sm text-muted-foreground">
          <p>This tool provides automated analysis based on various security indicators.</p>
          <p>Always use caution when visiting unfamiliar websites.</p>
        </div>
      </div>
    </div>
  );
};

export default Index;
