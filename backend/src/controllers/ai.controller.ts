import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { AuthenticatedRequest } from '../middleware/auth';
import { AIService } from '../services/ai.service';
import { sendSuccess } from '../utils/response';

export class AIController {
  static async analyze(req: Request, res: Response) {
    const { title = '', description } = req.body;
    const analysis = await AIService.analyzeComplaint(title, description);
    const matchedDepartment = await prisma.department.findUnique({
      where: { name: analysis.departmentRecommendation },
      select: { id: true, name: true },
    }).catch(() => null);
    const aiAnalysis = { ...analysis, departmentMatch: matchedDepartment };
    return sendSuccess(res, {
      aiAnalysis,
      // Kept for older report forms while they migrate to aiAnalysis.
      aiSummary: {
        summary: analysis.summary,
        category: analysis.predictedCategory,
        priority: analysis.recommendedPriority,
        recommendedDepartment: analysis.departmentRecommendation,
        suggestedDepartment: analysis.departmentRecommendation,
        severityScore: analysis.recommendedPriority === 'Critical' ? 10 : analysis.recommendedPriority === 'High' ? 8 : analysis.recommendedPriority === 'Low' ? 3 : 5,
        confidence: analysis.confidence,
      },
    });
  }

  static async chat(req: Request, res: Response) {
    const user = (req as AuthenticatedRequest).user!;
    const { message, history } = req.body;

    const formattedHistory = (history || []).map((h: any) => ({
      role: (h.role === 'user' || h.sender === 'user' ? 'user' : 'assistant') as
        | 'user'
        | 'assistant',
      content: h.content ?? h.text ?? '',
    }));

    const reply = await AIService.chatAssistant(
      user.id,
      message,
      formattedHistory,
      user.role
    );

    await prisma.chatHistory.create({
      data: {
        userId: user.id,
        message,
        response: reply,
      },
    });

    return sendSuccess(res, { reply });
  }

  static async imageAnalyze(req: Request, res: Response) {
    const { image } = req.body;
    const result = await AIService.analyzeImage(image);

    let message = '';
    if (result.isBlurry) {
      message = 'Image quality is poor. Please retake the photo.';
    } else if (result.isUnrelated) {
      message = 'This image does not appear to contain a civic issue.';
    }

    return sendSuccess(res, {
      detectedIssue: result.detectedIssue,
      confidence: result.confidence,
      isBlurry: result.isBlurry,
      isUnrelated: result.isUnrelated,
      message,
    });
  }
}
